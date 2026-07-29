---
name: Conversations schema
description: User-scoping added to conversations table; no routes use it yet.
---

`lib/db/src/schema/conversations.ts` has `userId` (nullable integer FK → users, onDelete cascade) and an index `conversations_user_id_idx` on that column.

Schema was pushed to the database with `drizzle-kit push`.

**Why:** Conversations were originally unscoped (global). Adding userId prepares for per-user chat history features without a destructive migration (nullable allows existing null rows).

**How to apply:** When conversation routes are added, filter by `eq(conversations.userId, req.user.id)` and reject requests where the conversation's userId does not match the authenticated user. Never expose conversations where userId is null to authenticated users (treat null as legacy/anonymous).
