import { sql } from "drizzle-orm";
import {
  type AnyPgColumn, boolean, check, customType, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid,
} from "drizzle-orm/pg-core";
import { gramToDb, toGram } from "../lib/gold";
import { senToDb, toSen } from "../lib/money";
import type { GoldForm, TradeType } from "../lib/gold";
import type { AccountType, CategoryKind, Kind } from "../lib/types";
import type { Mapping } from "../lib/import/table";

/** numeric(20,2) di database, bilangan bulat sen di aplikasi. */
const sen = customType<{ data: number; driverData: string }>({
  dataType: () => "numeric(20,2)",
  fromDriver: (value) => toSen(value),
  toDriver: (value) => senToDb(value),
});

/** numeric(18,4) gram di database, bilangan bulat 0,0001 gram di aplikasi. */
const gram = customType<{ data: number; driverData: string }>({
  dataType: () => "numeric(18,4)",
  fromDriver: (value) => toGram(value),
  toDriver: (value) => gramToDb(value),
});

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// RLS aktif tanpa kebijakan di semua tabel: Data API Supabase tidak bisa membaca apa pun.
// Server tersambung sebagai pemilik tabel sehingga tidak terpengaruh.

export const accounts = pgTable("accounts", {
  id: id(),
  name: text("name").notNull(),
  type: text("type").$type<AccountType>().notNull(),
  institution: text("institution"),
  last4: text("last4"),
  currency: text("currency").notNull().default("IDR"),
  /** Saldo pada awal hari openingDate. Utang (kartu kredit/pinjaman) bernilai minus. */
  openingBalance: sen("opening_balance").notNull().default(0),
  openingDate: date("opening_date", { mode: "string" }).notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: createdAt(),
}).enableRLS();

export const categories = pgTable("categories", {
  id: id(),
  name: text("name").notNull(),
  parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, { onDelete: "restrict" }),
  kind: text("kind").$type<CategoryKind>().notNull(),
  sort: integer("sort").notNull().default(0),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
}).enableRLS();

export const importBatches = pgTable("import_batches", {
  id: uuid("id").primaryKey(),
  accountId: uuid("account_id").notNull().references(() => accounts.id),
  fileName: text("file_name").notNull(),
  fileHash: text("file_hash").notNull(),
  source: text("source").notNull(),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  openingBalance: sen("opening_balance"),
  closingBalance: sen("closing_balance"),
  status: text("status").$type<"cocok" | "belum_cocok" | "tidak_bisa_dicek">().notNull(),
  difference: sen("difference"),
  insertedCount: integer("inserted_count").notNull(),
  mergedCount: integer("merged_count").notNull(),
  skippedCount: integer("skipped_count").notNull(),
  /** Saldo awal rekening sebelum impor ini mengubahnya, untuk pembatalan. */
  prevOpening: jsonb("prev_opening").$type<{ balance: number; date: string }>(),
  createdAt: createdAt(),
}).enableRLS();

export const transactions = pgTable("transactions", {
  id: id(),
  accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "restrict" }),
  date: date("date", { mode: "string" }).notNull(),
  /** Plus = masuk ke rekening, minus = keluar. */
  amount: sen("amount").notNull(),
  kind: text("kind").$type<Kind>().notNull(),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "restrict" }),
  /** Kategori "manual" tidak pernah ditimpa aturan otomatis. */
  categorySource: text("category_source").$type<"manual" | "rule">(),
  description: text("description").notNull().default(""),
  normDescription: text("norm_description").notNull().default(""),
  note: text("note"),
  source: text("source").$type<"manual" | "import">().notNull().default("manual"),
  importBatchId: uuid("import_batch_id").references(() => importBatches.id, { onDelete: "restrict" }),
  transferGroupId: uuid("transfer_group_id"),
  /** Transfer untuk beli/jual emas: tidak butuh rekening pasangan. */
  gold: boolean("gold").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [
  index("transactions_account_date").on(t.accountId, t.date),
  index("transactions_date").on(t.date),
  index("transactions_group").on(t.transferGroupId),
  index("transactions_batch").on(t.importBatchId),
  check("transactions_amount_nonzero", sql`${t.amount} <> 0`),
]).enableRLS();

export const categoryRules = pgTable("category_rules", {
  id: id(),
  priority: integer("priority").notNull(),
  pattern: text("pattern").notNull(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
  direction: text("direction").$type<"in" | "out">(),
  minAmount: sen("min_amount"),
  maxAmount: sen("max_amount"),
  setKind: text("set_kind").$type<"income" | "expense" | "transfer">().notNull(),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}).enableRLS();

/** Perubahan yang dilakukan impor pada transaksi lama, supaya impor bisa dibatalkan. */
export const importChanges = pgTable("import_changes", {
  batchId: uuid("batch_id").notNull().references(() => importBatches.id, { onDelete: "cascade" }),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id, { onDelete: "cascade" }),
  type: text("type").$type<"merge" | "pair">().notNull(),
  prev: jsonb("prev").$type<Record<string, unknown>>().notNull(),
}, (t) => [primaryKey({ columns: [t.batchId, t.transactionId, t.type] })]).enableRLS();

export const importTemplates = pgTable("import_templates", {
  accountId: uuid("account_id").primaryKey().references(() => accounts.id, { onDelete: "cascade" }),
  mapping: jsonb("mapping").$type<Mapping>().notNull(),
}).enableRLS();

export const loginAttempts = pgTable("login_attempts", {
  id: id(),
  ip: text("ip").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("login_attempts_ip_at").on(t.ip, t.at)]).enableRLS();

/** Pecahan kategori; jumlahnya selalu sama dengan nominal transaksinya. */
export const transactionSplits = pgTable("transaction_splits", {
  id: id(),
  transactionId: uuid("transaction_id").notNull().references(() => transactions.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").notNull().references(() => categories.id, { onDelete: "restrict" }),
  /** Tandanya sama dengan transaksinya. */
  amount: sen("amount").notNull(),
}, (t) => [index("transaction_splits_transaction").on(t.transactionId), check("transaction_splits_nonzero", sql`${t.amount} <> 0`)]).enableRLS();

export const goldHoldings = pgTable("gold_holdings", {
  id: id(),
  name: text("name").notNull(),
  form: text("form").$type<GoldForm>().notNull(),
  brand: text("brand"),
  location: text("location"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: createdAt(),
}).enableRLS();

export const goldTrades = pgTable("gold_trades", {
  id: id(),
  holdingId: uuid("holding_id").notNull().references(() => goldHoldings.id, { onDelete: "restrict" }),
  date: date("date", { mode: "string" }).notNull(),
  type: text("type").$type<TradeType>().notNull(),
  grams: gram("grams").notNull(),
  /** Gram x harga, belum termasuk biaya. Disimpan utuh karena pembelian emas digital sering dibulatkan. */
  amount: sen("amount").notNull(),
  fee: sen("fee").notNull().default(0),
  note: text("note"),
  /** Mutasi rekening untuk pembelian atau penjualan ini. */
  transactionId: uuid("transaction_id").unique().references(() => transactions.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  index("gold_trades_holding_date").on(t.holdingId, t.date),
  check("gold_trades_positive", sql`${t.grams} > 0 and ${t.amount} >= 0 and ${t.fee} >= 0`),
]).enableRLS();

/** Harga jual kembali (buyback) per gram. */
export const goldPrices = pgTable("gold_prices", {
  holdingId: uuid("holding_id").notNull().references(() => goldHoldings.id, { onDelete: "cascade" }),
  date: date("date", { mode: "string" }).notNull(),
  pricePerGram: sen("price_per_gram").notNull(),
}, (t) => [primaryKey({ columns: [t.holdingId, t.date] })]).enableRLS();

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
}).enableRLS();

export type Account = typeof accounts.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type CategoryRule = typeof categoryRules.$inferSelect;
export type ImportBatch = typeof importBatches.$inferSelect;
