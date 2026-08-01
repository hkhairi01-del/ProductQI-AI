import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useColors } from '@/hooks/useColors';
import { useAIChat } from '@/hooks/useAIChat';
import { useApp } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { UsageMeter } from '@/components/UsageMeter';
import type { ChatMessage } from '@/types';

const QUICK_PROMPTS = [
  'Find winning products under $20',
  'Best TikTok products right now',
  'Analyze home decor niche',
  'Low competition, high margin products',
  'Predict next viral product trend',
  'Best suppliers for beauty products',
];

function MessageBubble({ message, colors }: { message: ChatMessage; colors: ReturnType<typeof useColors> }) {
  const isUser = message.role === 'user';

  return (
    <View style={[styles.msgRow, isUser && styles.msgRowUser]}>
      {!isUser && (
        <View style={[styles.aiAvatar, { backgroundColor: `${colors.primary}22`, borderColor: colors.border }]}>
          <Feather name="cpu" size={14} color={colors.primary} />
        </View>
      )}
      <View
        style={[
          styles.bubble,
          isUser
            ? { backgroundColor: colors.primary }
            : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
        ]}
      >
        {!isUser && !message.content ? (
          <View style={styles.typingDots}>
            <View style={[styles.dot, { backgroundColor: colors.mutedForeground }]} />
            <View style={[styles.dot, styles.dot2, { backgroundColor: colors.mutedForeground }]} />
            <View style={[styles.dot, styles.dot3, { backgroundColor: colors.mutedForeground }]} />
          </View>
        ) : (
          <Text
            style={[
              styles.bubbleText,
              { color: isUser ? colors.primaryForeground : colors.foreground },
            ]}
          >
            {message.content}
          </Text>
        )}
      </View>
    </View>
  );
}

export default function AIScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { messages, isStreaming, error, sendMessage, clearMessages } = useAIChat();
  const { pendingAIQuery, setPendingAIQuery } = useApp();
  const { isPro, isAtLimit, usage, refresh: refreshSubscription } = useSubscription();
  const [input, setInput] = useState('');
  const listRef = useRef<FlatList>(null);

  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const bottomInset = Platform.OS === 'web' ? 34 : insets.bottom;

  // Auto-send any pending query that arrived from product detail
  useFocusEffect(
    React.useCallback(() => {
      if (pendingAIQuery && !isStreaming) {
        setPendingAIQuery(null);
        sendMessage(pendingAIQuery);
      }
    }, [pendingAIQuery, isStreaming, sendMessage, setPendingAIQuery])
  );

  const handleSend = () => {
    const text = input.trim();
    if (!text || isStreaming || isAtLimit) return;
    setInput('');
    sendMessage(text);
  };

  const handleQuickPrompt = (prompt: string) => {
    if (isStreaming || isAtLimit) return;
    sendMessage(prompt);
  };

  // Refresh usage count after each message completes
  useEffect(() => {
    if (!isStreaming && messages.length > 0) {
      refreshSubscription();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStreaming]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages.length]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: topInset + 8,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <View style={[styles.headerIcon, { backgroundColor: `${colors.primary}22` }]}>
            <Feather name="cpu" size={16} color={colors.primary} />
          </View>
          <View>
            <Text style={[styles.headerTitle, { color: colors.foreground }]}>ProductIntel AI</Text>
            <View style={styles.headerStatus}>
              <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
              <Text style={[styles.statusText, { color: colors.mutedForeground }]}>
                {isStreaming ? 'Analyzing...' : 'Ready'}
              </Text>
            </View>
          </View>
        </View>
        {messages.length > 0 && (
          <TouchableOpacity
            style={[styles.clearBtn, { borderColor: colors.border }]}
            onPress={clearMessages}
            activeOpacity={0.7}
          >
            <Feather name="trash-2" size={15} color={colors.mutedForeground} />
          </TouchableOpacity>
        )}
      </View>
      {/* Usage meter — shown below header for free users */}
      {!isPro && (
        <View style={styles.usageMeterWrap}>
          <UsageMeter compact />
        </View>
      )}

      {/* Messages */}
      {messages.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIcon, { backgroundColor: `${colors.primary}18` }]}>
            <Feather name="cpu" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            AI Product Intelligence
          </Text>
          <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
            Ask me anything about winning products, market trends, competitors, or suppliers.
          </Text>

          {/* Quick Prompts */}
          <View style={styles.quickPrompts}>
            {QUICK_PROMPTS.map((prompt) => (
              <TouchableOpacity
                key={prompt}
                style={[styles.quickPrompt, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => handleQuickPrompt(prompt)}
                activeOpacity={0.8}
              >
                <Feather name="zap" size={12} color={colors.primary} />
                <Text style={[styles.quickPromptText, { color: colors.foreground }]}>{prompt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <MessageBubble message={item} colors={colors} />}
          contentContainerStyle={[styles.msgList, { paddingBottom: 16 }]}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        />
      )}

      {/* Limit reached banner */}
      {isAtLimit && !isStreaming && (
        <View style={[styles.limitBanner, { backgroundColor: `${colors.warning}18`, borderColor: `${colors.warning}30` }]}>
          <Feather name="alert-circle" size={14} color={colors.warning} />
          <Text style={[styles.limitText, { color: colors.warning, flex: 1 }]}>
            Daily limit reached. Resets at midnight UTC.
          </Text>
        </View>
      )}

      {/* Error */}
      {error && (
        <View style={[
          styles.errorBanner,
          {
            backgroundColor: error.upgradeRequired
              ? `${colors.warning}18`
              : `${colors.destructive}22`,
          },
        ]}>
          <Feather
            name={error.upgradeRequired ? 'lock' : 'alert-circle'}
            size={14}
            color={error.upgradeRequired ? colors.warning : colors.destructive}
          />
          <Text style={[
            styles.errorText,
            { color: error.upgradeRequired ? colors.warning : colors.destructive },
          ]}>
            {error.message}
          </Text>
        </View>
      )}

      {/* Input Area */}
      <View
        style={[
          styles.inputArea,
          {
            borderTopColor: colors.border,
            backgroundColor: colors.background,
            paddingBottom: bottomInset + 8,
          },
        ]}
      >
        {/* Quick Prompt Bar (when messages exist) */}
        {messages.length > 0 && !isStreaming && (
          <View style={styles.inlineQuick}>
            {QUICK_PROMPTS.slice(0, 3).map((p) => (
              <TouchableOpacity
                key={p}
                style={[styles.inlineQuickChip, { backgroundColor: colors.secondary, borderColor: colors.border }]}
                onPress={() => handleQuickPrompt(p)}
                activeOpacity={0.8}
              >
                <Text style={[styles.inlineQuickText, { color: colors.mutedForeground }]} numberOfLines={1}>
                  {p}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={styles.inputRow}>
          <View
            style={[
              styles.inputWrap,
              { backgroundColor: colors.input, borderColor: colors.border },
            ]}
          >
            <TextInput
              style={[styles.textInput, { color: colors.foreground }]}
              value={input}
              onChangeText={setInput}
              placeholder="Ask about products, trends, competitors..."
              placeholderTextColor={colors.mutedForeground}
              multiline
              maxLength={1000}
              returnKeyType="send"
              onSubmitEditing={Platform.OS !== 'web' ? handleSend : undefined}
            />
          </View>
          <TouchableOpacity
            style={[
              styles.sendBtn,
              {
                backgroundColor: input.trim() && !isStreaming ? colors.primary : colors.secondary,
              },
            ]}
            onPress={handleSend}
            disabled={!input.trim() || isStreaming}
            activeOpacity={0.85}
          >
            {isStreaming ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <Feather
                name="send"
                size={16}
                color={input.trim() ? colors.primaryForeground : colors.mutedForeground}
              />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontFamily: 'Inter_700Bold' },
  headerStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, fontFamily: 'Inter_400Regular' },
  clearBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 12 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: { fontSize: 22, fontFamily: 'Inter_700Bold', textAlign: 'center' },
  emptyDesc: { fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center', lineHeight: 22, marginBottom: 8 },
  quickPrompts: { width: '100%', gap: 8 },
  quickPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  quickPromptText: { fontSize: 14, fontFamily: 'Inter_500Medium', flex: 1 },
  msgList: { paddingHorizontal: 16, paddingTop: 12 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 12 },
  msgRowUser: { flexDirection: 'row-reverse' },
  aiAvatar: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  bubble: { maxWidth: '78%', borderRadius: 16, padding: 12 },
  bubbleText: { fontSize: 14, fontFamily: 'Inter_400Regular', lineHeight: 22 },
  typingDots: { flexDirection: 'row', gap: 4, paddingVertical: 4, paddingHorizontal: 2 },
  dot: { width: 7, height: 7, borderRadius: 4, opacity: 0.4 },
  dot2: { opacity: 0.65 },
  dot3: { opacity: 0.9 },
  usageMeterWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  limitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  limitText: { fontSize: 13, fontFamily: 'Inter_500Medium' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
  },
  errorText: { fontSize: 13, fontFamily: 'Inter_500Medium', flex: 1 },
  inputArea: { borderTopWidth: 1, padding: 12, gap: 8 },
  inlineQuick: { flexDirection: 'row', gap: 8 },
  inlineQuickChip: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    overflow: 'hidden',
  },
  inlineQuickText: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  inputWrap: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxHeight: 120,
  },
  textInput: { fontSize: 14, fontFamily: 'Inter_400Regular', maxHeight: 100 },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
