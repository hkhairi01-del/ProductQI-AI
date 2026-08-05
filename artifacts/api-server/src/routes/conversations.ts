import { eq, desc, and } from "drizzle-orm";
import { Router } from "express";
import { db, conversations, messages } from "@workspace/db";
import { requireAuth, type RequestWithUser } from "../lib/auth";
import { logger } from "../lib/logger";
import { conversationsLimiter } from "../middlewares/rateLimiter";

const router = Router();

// Apply rate limiting before auth so abusers hit the limit early
router.use(conversationsLimiter);
// All conversation routes require authentication
router.use(requireAuth);

// ─── GET /api/conversations ───────────────────────────────────────────────────
// List the authenticated user's conversations (most recent first)
router.get("/", async (req, res) => {
  try {
    const userId = (req as unknown as RequestWithUser).user.id;
    const rows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.userId, userId))
      .orderBy(desc(conversations.createdAt))
      .limit(50);
    res.json({ conversations: rows });
  } catch (err) {
    logger.error({ err }, "List conversations error");
    res.status(500).json({ error: "Could not fetch conversations" });
  }
});

// ─── POST /api/conversations ──────────────────────────────────────────────────
// Create a new conversation (optionally seeded with an initial title)
router.post("/", async (req, res) => {
  try {
    const userId = (req as unknown as RequestWithUser).user.id;
    const { title } = req.body as { title?: string };

    const safeTitle = title?.trim().slice(0, 200) || "New Conversation";

    const [conv] = await db
      .insert(conversations)
      .values({ userId, title: safeTitle })
      .returning();

    res.status(201).json({ conversation: conv });
  } catch (err) {
    logger.error({ err }, "Create conversation error");
    res.status(500).json({ error: "Could not create conversation" });
  }
});

// ─── PATCH /api/conversations/:id ────────────────────────────────────────────
// Update a conversation's title
router.patch("/:id", async (req, res) => {
  try {
    const userId = (req as unknown as RequestWithUser).user.id;
    const convId = parseInt(req.params["id"] ?? "", 10);
    if (isNaN(convId)) {
      res.status(400).json({ error: "Invalid conversation id" });
      return;
    }

    const { title } = req.body as { title?: string };
    if (!title?.trim()) {
      res.status(400).json({ error: "title is required" });
      return;
    }

    // Verify ownership
    const [existing] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, userId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const [updated] = await db
      .update(conversations)
      .set({ title: title.trim().slice(0, 200) })
      .where(eq(conversations.id, convId))
      .returning();

    res.json({ conversation: updated });
  } catch (err) {
    logger.error({ err }, "Update conversation error");
    res.status(500).json({ error: "Could not update conversation" });
  }
});

// ─── DELETE /api/conversations/:id ───────────────────────────────────────────
// Delete a conversation and all its messages (cascade handles messages)
router.delete("/:id", async (req, res) => {
  try {
    const userId = (req as unknown as RequestWithUser).user.id;
    const convId = parseInt(req.params["id"] ?? "", 10);
    if (isNaN(convId)) {
      res.status(400).json({ error: "Invalid conversation id" });
      return;
    }

    const [existing] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, userId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    await db.delete(conversations).where(eq(conversations.id, convId));
    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, "Delete conversation error");
    res.status(500).json({ error: "Could not delete conversation" });
  }
});

// ─── GET /api/conversations/:id/messages ─────────────────────────────────────
// Load messages for a conversation
router.get("/:id/messages", async (req, res) => {
  try {
    const userId = (req as unknown as RequestWithUser).user.id;
    const convId = parseInt(req.params["id"] ?? "", 10);
    if (isNaN(convId)) {
      res.status(400).json({ error: "Invalid conversation id" });
      return;
    }

    // Verify ownership
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, userId)))
      .limit(1);

    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, convId))
      .orderBy(messages.createdAt);

    res.json({ messages: rows });
  } catch (err) {
    logger.error({ err }, "Get messages error");
    res.status(500).json({ error: "Could not fetch messages" });
  }
});

// ─── POST /api/conversations/:id/messages ────────────────────────────────────
// Append one or more messages to a conversation
router.post("/:id/messages", async (req, res) => {
  try {
    const userId = (req as unknown as RequestWithUser).user.id;
    const convId = parseInt(req.params["id"] ?? "", 10);
    if (isNaN(convId)) {
      res.status(400).json({ error: "Invalid conversation id" });
      return;
    }

    // Verify ownership
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, userId)))
      .limit(1);

    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const { msgs } = req.body as {
      msgs: { role: string; content: string }[];
    };

    if (!Array.isArray(msgs) || msgs.length === 0) {
      res.status(400).json({ error: "msgs array is required" });
      return;
    }
    if (msgs.length > 50) {
      res.status(400).json({ error: "Too many messages in one request (max 50)" });
      return;
    }

    const validRoles = new Set(["user", "assistant"]);
    const values = msgs
      .filter((m) => validRoles.has(m.role) && typeof m.content === "string")
      .map((m) => ({
        conversationId: convId,
        role: m.role,
        content: m.content.slice(0, 32_000), // guard against huge messages
      }));

    if (values.length === 0) {
      res.status(400).json({ error: "No valid messages provided" });
      return;
    }

    const inserted = await db.insert(messages).values(values).returning();
    res.status(201).json({ messages: inserted });
  } catch (err) {
    logger.error({ err }, "Save messages error");
    res.status(500).json({ error: "Could not save messages" });
  }
});

export default router;
