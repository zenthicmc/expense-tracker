import { eq, inArray } from "drizzle-orm";
import { categories, transactions, transactionSplits } from "@/db/schema";
import type { Db } from "@/db/types";
import { UserError } from "@/lib/errors";

export type SplitInput = { categoryId: string; amount: number };
export type SplitRow = { categoryId: string; categoryName: string; amount: number };

export async function splitsOf(db: Db, transactionIds: string[]): Promise<Map<string, SplitRow[]>> {
  const result = new Map<string, SplitRow[]>();
  if (!transactionIds.length) return result;
  const rows = await db.select({
    transactionId: transactionSplits.transactionId, categoryId: transactionSplits.categoryId, categoryName: categories.name, amount: transactionSplits.amount,
  }).from(transactionSplits).innerJoin(categories, eq(categories.id, transactionSplits.categoryId))
    .where(inArray(transactionSplits.transactionId, transactionIds));
  for (const { transactionId, ...split } of rows) result.set(transactionId, [...(result.get(transactionId) ?? []), split]);
  for (const list of result.values()) list.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return result;
}

/** Nominal pecahan diisi tanpa tanda; tandanya mengikuti transaksi. Daftar kosong berarti batal dipecah. */
export async function setSplits(db: Db, transactionId: string, parts: SplitInput[]): Promise<void> {
  await db.transaction(async (tx) => {
    const [t] = await tx.select().from(transactions).where(eq(transactions.id, transactionId)).for("update");
    if (!t) throw new UserError("Transaksi tidak ditemukan.");
    await tx.delete(transactionSplits).where(eq(transactionSplits.transactionId, transactionId));
    if (parts.length === 0) {
      await tx.update(transactions).set({ categoryId: null, categorySource: null }).where(eq(transactions.id, transactionId));
      return;
    }
    if (t.kind !== "income" && t.kind !== "expense") throw new UserError("Hanya pemasukan dan pengeluaran yang bisa dipecah.");
    if (parts.length < 2) throw new UserError("Pecah minimal menjadi dua kategori.");
    if (parts.some((p) => p.amount <= 0)) throw new UserError("Nominal tiap pecahan harus lebih dari nol.");
    if (new Set(parts.map((p) => p.categoryId)).size !== parts.length) throw new UserError("Kategori yang sama dipilih dua kali.");
    if (parts.reduce((s, p) => s + p.amount, 0) !== Math.abs(t.amount)) throw new UserError("Jumlah pecahan harus sama dengan nominal transaksi.");
    const found = await tx.select({ id: categories.id, kind: categories.kind }).from(categories).where(inArray(categories.id, parts.map((p) => p.categoryId)));
    if (found.length !== parts.length || found.some((c) => c.kind !== t.kind)) throw new UserError("Kategori tidak sesuai dengan jenis transaksi.");
    const sign = t.amount < 0 ? -1 : 1;
    await tx.insert(transactionSplits).values(parts.map((p) => ({ transactionId, categoryId: p.categoryId, amount: sign * p.amount })));
    // "manual" mencegah aturan otomatis menimpa pecahan ini.
    await tx.update(transactions).set({ categoryId: null, categorySource: "manual" }).where(eq(transactions.id, transactionId));
  });
}
