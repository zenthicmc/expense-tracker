import { randomUUID } from "node:crypto";
import { and, asc, countDistinct, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { accounts, categories, transactions, transactionSplits } from "@/db/schema";
import type { Db } from "@/db/types";
import { addDays, diffDays } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { MATCH_WINDOW_DAYS } from "@/lib/import/classify";
import { toSen } from "@/lib/money";
import { normalizeDescription } from "@/lib/text";
import type { Kind } from "@/lib/types";
import { unlinkNonGold } from "./gold";
import { splitsOf, type SplitRow } from "./splits";

export const PAGE_SIZE = 50;

export type TxFilters = {
  q?: string; from?: string; to?: string; accountId?: string;
  /** id kategori (termasuk anaknya) atau "none". */
  categoryId?: string;
  kind?: Kind; min?: number; max?: number;
  unpaired?: boolean; batchId?: string;
};

export type TxRow = {
  id: string; date: string; amount: number; kind: Kind; description: string; note: string | null;
  source: "manual" | "import"; gold: boolean; transferGroupId: string | null;
  accountId: string; accountName: string;
  categoryId: string | null; categoryName: string | null; parentName: string | null;
  pairId: string | null; pairAccountId: string | null; pairAccountName: string | null; pairSource: "manual" | "import" | null;
  splits: SplitRow[];
};

/** Kategori dan nominal sebenarnya setelah pecahan, untuk query yang di-join dengan transaction_splits. */
export const effectiveCategory = sql`coalesce(${transactionSplits.categoryId}, ${transactions.categoryId})`;
export const effectiveAmount = sql`coalesce(${transactionSplits.amount}, ${transactions.amount})`;
export const isSplit = sql`exists (select 1 from transaction_splits s where s.transaction_id = ${transactions.id})`;
export const notSplit = sql`not ${isSplit}`;

const likeText = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

/** `rows` menyaring transaksi; `parts` menyaring pecahannya supaya jumlahnya sama dengan dasbor. */
async function buildWhere(db: Db, f: TxFilters): Promise<{ rows: SQL | undefined; parts: SQL | undefined }> {
  const where: (SQL | undefined)[] = [];
  if (f.q) where.push(or(ilike(transactions.description, likeText(f.q)), ilike(transactions.note, likeText(f.q))));
  if (f.from) where.push(gte(transactions.date, f.from));
  if (f.to) where.push(lte(transactions.date, f.to));
  if (f.accountId) where.push(eq(transactions.accountId, f.accountId));
  if (f.kind) where.push(eq(transactions.kind, f.kind));
  if (f.min !== undefined) where.push(gte(sql`abs(${transactions.amount})`, f.min / 100));
  if (f.max !== undefined) where.push(lte(sql`abs(${transactions.amount})`, f.max / 100));
  if (f.batchId) where.push(eq(transactions.importBatchId, f.batchId));
  if (f.unpaired) where.push(and(eq(transactions.kind, "transfer"), isNull(transactions.transferGroupId), eq(transactions.gold, false)));
  if (f.categoryId === "none") {
    where.push(and(isNull(transactions.categoryId), inArray(transactions.kind, ["income", "expense"]), notSplit));
  } else if (f.categoryId) {
    const children = await db.select({ id: categories.id }).from(categories).where(eq(categories.parentId, f.categoryId));
    const ids = [f.categoryId, ...children.map((c) => c.id)];
    const list = sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
    return {
      rows: and(...where, or(inArray(transactions.categoryId, ids), sql`exists (select 1 from transaction_splits s where s.transaction_id = ${transactions.id} and s.category_id in (${list}))`)),
      parts: and(...where, sql`${effectiveCategory} in (${list})`),
    };
  }
  return { rows: and(...where), parts: and(...where) };
}

const pair = alias(transactions, "pair");
const pairAccount = alias(accounts, "pair_account");
const parent = alias(categories, "parent");

function selectRows(db: Db) {
  return db.select({
    id: transactions.id, date: transactions.date, amount: transactions.amount, kind: transactions.kind,
    description: transactions.description, note: transactions.note, source: transactions.source, gold: transactions.gold,
    transferGroupId: transactions.transferGroupId,
    accountId: transactions.accountId, accountName: accounts.name,
    categoryId: transactions.categoryId, categoryName: categories.name, parentName: parent.name,
    pairId: pair.id, pairAccountId: pair.accountId, pairAccountName: pairAccount.name, pairSource: pair.source,
  })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(parent, eq(parent.id, categories.parentId))
    .leftJoin(pair, and(eq(pair.transferGroupId, transactions.transferGroupId), ne(pair.id, transactions.id)))
    .leftJoin(pairAccount, eq(pairAccount.id, pair.accountId));
}

export type TxPage = { rows: TxRow[]; total: number; income: number; expense: number; page: number; pageCount: number };

export async function listTransactions(db: Db, filters: TxFilters, page = 1): Promise<TxPage> {
  const where = await buildWhere(db, filters);
  const [summary] = await db.select({
    total: countDistinct(transactions.id),
    income: sql<string>`coalesce(sum(${effectiveAmount}) filter (where ${transactions.kind} = 'income'), 0)`,
    expense: sql<string>`coalesce(-sum(${effectiveAmount}) filter (where ${transactions.kind} = 'expense'), 0)`,
  }).from(transactions).leftJoin(transactionSplits, eq(transactionSplits.transactionId, transactions.id)).where(where.parts);
  const pageCount = Math.max(1, Math.ceil(summary.total / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pageCount);
  const found = await selectRows(db).where(where.rows)
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
    .limit(PAGE_SIZE).offset((current - 1) * PAGE_SIZE);
  const splits = await splitsOf(db, found.map((r) => r.id));
  const rows = found.map((r) => ({ ...r, splits: splits.get(r.id) ?? [] }));
  return { rows, total: summary.total, income: toSen(summary.income), expense: toSen(summary.expense), page: current, pageCount };
}

async function getTx(db: Db, id: string): Promise<TxRow> {
  const [row] = await selectRows(db).where(eq(transactions.id, id));
  if (!row) throw new UserError("Transaksi tidak ditemukan.");
  return { ...row, splits: (await splitsOf(db, [id])).get(id) ?? [] };
}

export type TxInput =
  | { kind: "income" | "expense"; accountId: string; date: string; amount: number; categoryId: string | null; description: string; note: string | null; refund: boolean }
  | { kind: "transfer"; accountId: string; toAccountId: string; date: string; amount: number; description: string; note: string | null }
  | { kind: "gold"; side: "buy" | "sell"; accountId: string; date: string; amount: number; description: string; note: string | null }
  /** amount boleh minus. */
  | { kind: "adjustment"; accountId: string; date: string; amount: number; description: string; note: string | null };

async function assertCategory(db: Db, categoryId: string | null, kind: "income" | "expense") {
  if (!categoryId) return;
  const [c] = await db.select({ kind: categories.kind }).from(categories).where(eq(categories.id, categoryId));
  if (!c) throw new UserError("Kategori tidak ditemukan.");
  if (c.kind !== kind) throw new UserError("Kategori tidak sesuai dengan jenis transaksi.");
}

const manualBase = (input: TxInput) => ({
  accountId: input.accountId, date: input.date, description: input.description,
  normDescription: normalizeDescription(input.description), note: input.note, source: "manual" as const, categorySource: "manual" as const,
});

/** Isi baris untuk semua jenis kecuali transfer, yang terdiri dari dua baris. */
async function manualValues(db: Db, input: Exclude<TxInput, { kind: "transfer" }>) {
  if (input.kind === "income" || input.kind === "expense") await assertCategory(db, input.categoryId, input.kind);
  return {
    ...manualBase(input),
    ...(input.kind === "gold" ? { kind: "transfer" as const, gold: true, categoryId: null, amount: input.side === "buy" ? -input.amount : input.amount }
      : input.kind === "adjustment" ? { kind: "adjustment" as const, gold: false, categoryId: null, amount: input.amount }
      : {
          kind: input.kind, gold: false, categoryId: input.categoryId, categorySource: input.categoryId ? ("manual" as const) : null,
          // Pengembalian dana: pengeluaran bernilai plus, mengurangi total kategorinya.
          amount: input.kind === "expense" && !input.refund ? -input.amount : input.amount,
        }),
  };
}

async function insertManual(db: Db, input: TxInput): Promise<string> {
  if (input.kind === "transfer") {
    const base = manualBase(input);
    if (input.accountId === input.toAccountId) throw new UserError("Rekening asal dan tujuan harus berbeda.");
    const transferGroupId = randomUUID();
    const rows = await db.insert(transactions).values([
      { ...base, kind: "transfer", amount: -input.amount, transferGroupId },
      { ...base, kind: "transfer", amount: input.amount, transferGroupId, accountId: input.toAccountId },
    ]).returning({ id: transactions.id });
    return rows[0].id;
  }
  const [row] = await db.insert(transactions).values(await manualValues(db, input)).returning({ id: transactions.id });
  return row.id;
}

export async function createTransaction(db: Db, input: TxInput): Promise<string> {
  return db.transaction((tx) => insertManual(tx, input));
}

/** Transaksi manual boleh diubah seluruhnya; pasangan transfernya ikut berubah. */
export async function updateManual(db: Db, id: string, input: TxInput): Promise<void> {
  await db.transaction(async (tx) => {
    const old = await getTx(tx, id);
    if (old.source !== "manual" || old.pairSource === "import") {
      throw new UserError("Tanggal dan nominal transaksi dari e-statement tidak bisa diubah.");
    }
    if (input.kind === "transfer" || old.pairId) {
      await tx.delete(transactions).where(inArray(transactions.id, old.pairId ? [id, old.pairId] : [id]));
      await insertManual(tx, input);
      return;
    }
    const values = await manualValues(tx, input);
    // Pecahan hanya masih berlaku bila jenis dan nominalnya tetap.
    const keepSplits = old.splits.length > 0 && old.kind === values.kind && old.amount === values.amount;
    if (!keepSplits) await tx.delete(transactionSplits).where(eq(transactionSplits.transactionId, id));
    await tx.update(transactions).set(keepSplits ? { ...values, categoryId: null, categorySource: "manual" } : values).where(eq(transactions.id, id));
    if (old.gold && !values.gold) await unlinkNonGold(tx);
  });
}

/** Cara mengelompokkan transaksi tanpa menyentuh tanggal dan nominalnya. */
export type Classification = { kind: "income" | "expense" | "transfer" | "gold"; categoryId: string | null };

async function classifyOne(db: Db, id: string, c: Classification, note?: string | null): Promise<void> {
  const old = await getTx(db, id);
  if (old.transferGroupId) {
    if (c.kind !== "transfer") throw new UserError("Lepaskan pasangan transfer terlebih dahulu.");
    if (note !== undefined) await db.update(transactions).set({ note }).where(eq(transactions.id, id));
    return;
  }
  if (c.kind === "income" && old.amount < 0) throw new UserError("Uang keluar tidak bisa dijadikan pemasukan.");
  const isFlow = c.kind === "income" || c.kind === "expense";
  // Tanpa perubahan jenis maupun kategori, pecahan yang ada dipertahankan (misalnya hanya mengubah catatan).
  if (old.splits.length > 0 && c.kind === old.kind && c.categoryId === null) {
    if (note !== undefined) await db.update(transactions).set({ note }).where(eq(transactions.id, id));
    return;
  }
  await db.delete(transactionSplits).where(eq(transactionSplits.transactionId, id));
  if (isFlow) await assertCategory(db, c.categoryId, c.kind as "income" | "expense");
  await db.update(transactions).set({
    kind: c.kind === "gold" ? "transfer" : c.kind,
    gold: c.kind === "gold",
    categoryId: isFlow ? c.categoryId : null,
    categorySource: isFlow && !c.categoryId ? null : "manual",
    ...(note !== undefined ? { note } : {}),
  }).where(eq(transactions.id, id));
  if (old.gold && c.kind !== "gold") await unlinkNonGold(db);
}

export async function classify(db: Db, ids: string[], c: Classification, note?: string | null): Promise<void> {
  await db.transaction(async (tx) => {
    for (const id of ids) await classifyOne(tx, id, c, note);
  });
}

/** Menghapus transaksi; sisi transfer pasangannya ikut terhapus. */
export async function deleteTransactions(db: Db, ids: string[]): Promise<number> {
  return db.transaction(async (tx) => {
    const groups = (await tx.select({ g: transactions.transferGroupId }).from(transactions).where(inArray(transactions.id, ids)))
      .flatMap((r) => (r.g ? [r.g] : []));
    const deleted = await tx.delete(transactions)
      .where(groups.length ? or(inArray(transactions.id, ids), inArray(transactions.transferGroupId, groups)) : inArray(transactions.id, ids))
      .returning({ id: transactions.id });
    return deleted.length;
  });
}

export type PairOption = { id: string; date: string; amount: number; description: string; accountName: string };

/** Calon pasangan transfer: nominal sama, arah berlawanan, rekening lain, selisih maksimal 3 hari. */
export async function pairOptions(db: Db, id: string): Promise<PairOption[]> {
  const tx = await getTx(db, id);
  return db.select({
    id: transactions.id, date: transactions.date, amount: transactions.amount, description: transactions.description, accountName: accounts.name,
  }).from(transactions).innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(and(
      eq(transactions.amount, -tx.amount), ne(transactions.accountId, tx.accountId), isNull(transactions.transferGroupId),
      eq(transactions.gold, false), ne(transactions.kind, "adjustment"), notSplit,
      gte(transactions.date, addDays(tx.date, -MATCH_WINDOW_DAYS)), lte(transactions.date, addDays(tx.date, MATCH_WINDOW_DAYS)),
    ))
    .orderBy(asc(sql`abs(${transactions.date} - ${tx.date}::date)`));
}

export async function pairTransactions(db: Db, idA: string, idB: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [a, b] = [await getTx(tx, idA), await getTx(tx, idB)];
    const valid = !a.splits.length && !b.splits.length && a.amount === -b.amount && a.accountId !== b.accountId && !a.transferGroupId && !b.transferGroupId
      && Math.abs(diffDays(a.date, b.date)) <= MATCH_WINDOW_DAYS;
    if (!valid) throw new UserError("Kedua transaksi ini tidak bisa dipasangkan.");
    await tx.update(transactions)
      .set({ kind: "transfer", gold: false, categoryId: null, categorySource: "manual", transferGroupId: randomUUID() })
      .where(inArray(transactions.id, [idA, idB]));
    if (a.gold || b.gold) await unlinkNonGold(tx);
  });
}

export async function unpairTransaction(db: Db, id: string): Promise<void> {
  const tx = await getTx(db, id);
  if (!tx.transferGroupId) return;
  await db.update(transactions).set({ transferGroupId: null }).where(eq(transactions.transferGroupId, tx.transferGroupId));
}
