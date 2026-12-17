import {
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Real fetched product data (Phase 2). One row per (source, external_id):
 * the latest fetched snapshot of a marketplace listing, with provenance.
 * `fields` holds the normalised product exactly as served by the API
 * (title, prices, rating, orders, score inputs, ...); nothing in here is
 * AI-generated. Rows are upserted on every fresh upstream fetch and used
 * as a labelled stale fallback when an upstream source is unreachable.
 */
export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    /** 'aliexpress' | 'ebay' | 'etsy' (future licensed providers may add more) */
    source: text("source").notNull(),
    /** The source's own product/listing id, as a string. */
    externalId: text("external_id").notNull(),
    title: text("title").notNull(),
    sourceUrl: text("source_url"),
    imageUrl: text("image_url"),
    category: text("category"),
    /** Normalised fetched fields (the API product object, minus score). */
    fields: jsonb("fields").notNull(),
    /** { source, fetchedAt, sourceUrl, fieldsUsed[] } */
    provenance: jsonb("provenance").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("products_source_external_id_idx").on(t.source, t.externalId),
    index("products_source_fetched_at_idx").on(t.source, t.fetchedAt),
  ],
);

/**
 * Append-only history of fetched product states, one row per product per
 * fresh fetch. This is what makes honest trend lines possible later:
 * change over time is computed from our own snapshots, never invented.
 */
export const productSnapshots = pgTable(
  "product_snapshots",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    externalId: text("external_id").notNull(),
    /** Normalised fetched fields at snapshot time. */
    fields: jsonb("fields").notNull(),
    provenance: jsonb("provenance").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("product_snapshots_product_fetched_idx").on(t.productId, t.fetchedAt),
    index("product_snapshots_source_fetched_idx").on(t.source, t.fetchedAt),
  ],
);

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;
export type ProductSnapshot = typeof productSnapshots.$inferSelect;
export type InsertProductSnapshot = typeof productSnapshots.$inferInsert;
