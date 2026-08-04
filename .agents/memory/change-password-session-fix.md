---
name: change-password session invalidation
description: Changing a password invalidates all other sessions except the one used to make the change — security fix applied during production audit.
---

# change-password session invalidation

## Rule
After updating `passwordHash`, the auth route deletes all sessions for the user **except the current request's token** (so the user stays logged in on the device they changed from).

```sql
DELETE FROM sessions WHERE user_id = $userId AND token != $currentToken
```

**Why:** Without this, an attacker holding a stolen session token could keep using the account indefinitely after the victim changed their password.

**How to apply:** Any refactor of the change-password flow in `artifacts/api-server/src/routes/auth.ts` must preserve the selective session invalidation. The `sql` template from drizzle-orm is used for the raw WHERE clause.
