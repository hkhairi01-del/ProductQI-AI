import { date, integer, pgTable, serial, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { users } from "./users";

export const usageLogs = pgTable(
  "usage_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** ISO date string: YYYY-MM-DD */
    date: date("date").notNull(),
    /** Number of AI analyses consumed on this date */
    analysisCount: integer("analysis_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("usage_logs_user_date_idx").on(t.userId, t.date),
  ],
);

export type UsageLog = typeof usageLogs.$inferSelect;
