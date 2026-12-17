/**
 * useAIChat — persistent AI chat hook.
 *
 * Messages stream via SSE from /api/intelligence/chat/stream.
 * After each completed exchange, the user + assistant messages are saved to
 * /api/conversations/:id/messages so the history survives navigation.
 */
import { useState, useCallback, useRef, useEffect } from 'react';
import { fetch } from 'expo/fetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ChatMessage } from '@/types';
import { apiUrl } from '@/utils/apiBase';
import { messageFromErrorBody } from '@/utils/errorMessage';

const AUTH_TOKEN_KEY = 'productintel:auth_token';
const getBase = () => apiUrl('/api');
const getIntelBase = () => `${getBase()}/intelligence`;
const getConvBase = () => `${getBase()}/conversations`;

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export interface ChatError {
  message: string;
  upgradeRequired?: boolean;
  resetAt?: string;
  limit?: number;
  used?: number;
}

interface ConversationMeta {
  id: number;
  title: string;
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Create a new conversation on the server and return its id. */
async function createConversation(firstMessage: string): Promise<number | null> {
  try {
    const headers = await authHeaders();
    const title = firstMessage.slice(0, 80);
    const res = await globalThis.fetch(`${getConvBase()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ title }),
    });
    if (!res.ok) return null;
    const data = await res.json() as { conversation: { id: number } };
    return data.conversation.id;
  } catch {
    return null;
  }
}

/** Persist a pair of messages (user + assistant) to the server. */
async function saveMessages(
  convId: number,
  userContent: string,
  assistantContent: string,
): Promise<void> {
  try {
    const headers = await authHeaders();
    await globalThis.fetch(`${getConvBase()}/${convId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({
        msgs: [
          { role: 'user', content: userContent },
          { role: 'assistant', content: assistantContent },
        ],
      }),
    });
  } catch {
    // Best-effort — persistence failure should not break the chat UX
  }
}

/** Load all messages for an existing conversation. */
async function loadConversationMessages(
  convId: number,
): Promise<ChatMessage[]> {
  try {
    const headers = await authHeaders();
    const res = await globalThis.fetch(`${getConvBase()}/${convId}/messages`, {
      headers,
    });
    if (!res.ok) return [];
    const data = await res.json() as {
      messages: { id: number; role: string; content: string; createdAt: string }[];
    };
    return data.messages.map((m) => ({
      id: String(m.id),
      role: m.role as 'user' | 'assistant',
      content: m.content,
      timestamp: new Date(m.createdAt),
    }));
  } catch {
    return [];
  }
}

/** Load the user's conversation list from the server. */
async function fetchConversations(): Promise<ConversationMeta[]> {
  try {
    const headers = await authHeaders();
    const res = await globalThis.fetch(`${getConvBase()}`, { headers });
    if (!res.ok) return [];
    const data = await res.json() as { conversations: ConversationMeta[] };
    return data.conversations;
  } catch {
    return [];
  }
}

export function useAIChat(initialConversationId?: number) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const [conversationId, setConversationId] = useState<number | null>(
    initialConversationId ?? null,
  );
  const [isLoadingHistory, setIsLoadingHistory] = useState(!!initialConversationId);
  const abortRef = useRef<AbortController | null>(null);

  // Load history if a conversation id is provided on mount
  useEffect(() => {
    if (!initialConversationId) {
      setIsLoadingHistory(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const msgs = await loadConversationMessages(initialConversationId);
      if (!cancelled) {
        setMessages(msgs);
        setIsLoadingHistory(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialConversationId]);

  const sendMessage = useCallback(async (userText: string) => {
    if (!userText.trim() || isStreaming) return;

    setError(null);

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: userText.trim(),
      timestamp: new Date(),
    };

    const assistantId = generateId();
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let assistantContent = '';

    try {
      const token = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
      const historyToSend = messages.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const response = await fetch(`${getIntelBase()}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: userText.trim(), history: historyToSend }),
        signal: controller.signal,
      });

      // Handle non-streaming error responses (401, 403, 429, etc.)
      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => '');
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(text);
        } catch {}

        const chatErr: ChatError = {
          message:
            messageFromErrorBody(response.status, parsed) ??
            `Request failed (${response.status})`,
          upgradeRequired: (parsed.upgradeRequired as boolean) ?? false,
          resetAt: parsed.resetAt as string | undefined,
          limit: parsed.limit as number | undefined,
          used: parsed.used as number | undefined,
        };
        setError(chatErr);
        // Remove the empty assistant placeholder
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const payload = JSON.parse(line.slice(6)) as {
              content?: string;
              done?: boolean;
              error?: string;
            };
            if (payload.error) {
              setError({ message: payload.error });
              break;
            }
            if (payload.done) break;
            if (payload.content) {
              assistantContent += payload.content;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: m.content + payload.content }
                    : m,
                ),
              );
            }
          } catch {
            // Skip malformed SSE lines
          }
        }
      }

      // Persist the completed exchange to the server
      if (assistantContent.trim()) {
        let convId = conversationId;
        if (!convId) {
          convId = await createConversation(userText.trim());
          if (convId) setConversationId(convId);
        }
        if (convId) {
          saveMessages(convId, userText.trim(), assistantContent.trim());
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Stream error';
      setError({ message: msg });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: 'Something went wrong. Please try again.' }
            : m,
        ),
      );
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }, [messages, isStreaming, conversationId]);

  const clearMessages = useCallback(() => {
    setMessages([]);
    setError(null);
    setConversationId(null);
  }, []);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  return {
    messages,
    isStreaming,
    error,
    conversationId,
    isLoadingHistory,
    sendMessage,
    clearMessages,
    stopStreaming,
  };
}

/** Hook to list and manage the user's past conversations. */
export function useConversations() {
  const [conversations, setConversations] = useState<ConversationMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    const data = await fetchConversations();
    setConversations(data);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const deleteConversation = useCallback(async (id: number) => {
    try {
      const headers = await authHeaders();
      await globalThis.fetch(`${getConvBase()}/${id}`, {
        method: 'DELETE',
        headers,
      });
      setConversations((prev) => prev.filter((c) => c.id !== id));
    } catch {
      // Best-effort
    }
  }, []);

  return { conversations, isLoading, refresh: load, deleteConversation };
}
