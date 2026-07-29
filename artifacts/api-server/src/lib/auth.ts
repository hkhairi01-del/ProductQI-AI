import { and, eq, gt } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db, sessions, users, type SafeUser, type User } from "@workspace/db";

export interface RequestWithUser extends Request {
  user: SafeUser;
  sessionToken: string;
}

export function omitPasswordHash(user: User): SafeUser {
  const { passwordHash: _, ...safe } = user;
  return safe;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const token = authHeader.slice(7);

  try {
    const rows = await db
      .select()
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
      .limit(1);

    if (!rows.length) {
      res.status(401).json({ error: "Invalid or expired session" });
      return;
    }

    (req as RequestWithUser).user = omitPasswordHash(rows[0].users);
    (req as RequestWithUser).sessionToken = token;
    next();
  } catch {
    res.status(500).json({ error: "Authentication check failed" });
  }
}
