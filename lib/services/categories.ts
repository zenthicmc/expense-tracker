import { and, asc, count, eq, isNull } from "drizzle-orm";
import { categories, categoryRules, transactions, transactionSplits } from "@/db/schema";
import type { Db } from "@/db/types";
import { UserError } from "@/lib/errors";
import type { CategoryKind, CategoryOption } from "@/lib/types";

export type CategoryRow = CategoryOption & { archived: boolean; transactionCount: number };

export async function listCategories(db: Db): Promise<CategoryRow[]> {
  const rows = await db.select({ category: categories, transactionCount: count(transactions.id) })
    .from(categories).leftJoin(transactions, eq(transactions.categoryId, categories.id))
    .groupBy(categories.id).orderBy(asc(categories.sort), asc(categories.name));
  return rows.map(({ category: c, transactionCount }) => ({
    id: c.id, name: c.name, parentId: c.parentId, kind: c.kind, archived: c.archivedAt !== null, transactionCount,
  }));
}

export async function activeCategories(db: Db): Promise<CategoryOption[]> {
  return db.select({ id: categories.id, name: categories.name, parentId: categories.parentId, kind: categories.kind })
    .from(categories).where(isNull(categories.archivedAt)).orderBy(asc(categories.sort), asc(categories.name));
}

async function getCategory(db: Db, id: string) {
  const [row] = await db.select().from(categories).where(eq(categories.id, id));
  if (!row) throw new UserError("Kategori tidak ditemukan.");
  return row;
}

export async function createCategory(db: Db, input: { name: string; kind: CategoryKind; parentId: string | null }): Promise<string> {
  if (input.parentId) {
    const parent = await getCategory(db, input.parentId);
    if (parent.parentId) throw new UserError("Kategori hanya boleh dua tingkat.");
    if (parent.kind !== input.kind) throw new UserError("Jenis kategori harus sama dengan induknya.");
  }
  const [row] = await db.insert(categories).values({ ...input, sort: 1000 }).returning({ id: categories.id });
  return row.id;
}

export async function renameCategory(db: Db, id: string, name: string): Promise<void> {
  await getCategory(db, id);
  await db.update(categories).set({ name }).where(eq(categories.id, id));
}

/** Mengarsipkan induk ikut mengarsipkan anaknya. Transaksi lama tidak berubah. */
export async function setCategoryArchived(db: Db, id: string, archived: boolean): Promise<void> {
  const category = await getCategory(db, id);
  const archivedAt = archived ? new Date() : null;
  await db.transaction(async (tx) => {
    await tx.update(categories).set({ archivedAt }).where(eq(categories.id, id));
    if (archived) await tx.update(categories).set({ archivedAt }).where(eq(categories.parentId, id));
    else if (category.parentId) await tx.update(categories).set({ archivedAt: null }).where(eq(categories.id, category.parentId));
  });
}

/** Memindahkan semua transaksi dan aturan ke kategori tujuan, lalu menghapus kategori asal. */
export async function mergeCategory(db: Db, fromId: string, toId: string): Promise<void> {
  if (fromId === toId) throw new UserError("Pilih kategori tujuan yang berbeda.");
  const [from, to] = [await getCategory(db, fromId), await getCategory(db, toId)];
  if (from.kind !== to.kind) throw new UserError("Hanya kategori sejenis yang bisa digabung.");
  await db.transaction(async (tx) => {
    const children = await tx.select({ id: categories.id }).from(categories).where(eq(categories.parentId, fromId));
    if (children.length) {
      if (to.parentId) throw new UserError("Kategori yang punya anak hanya bisa digabung ke kategori induk.");
      await tx.update(categories).set({ parentId: toId }).where(eq(categories.parentId, fromId));
    }
    await tx.update(transactions).set({ categoryId: toId }).where(eq(transactions.categoryId, fromId));
    await tx.update(transactionSplits).set({ categoryId: toId }).where(eq(transactionSplits.categoryId, fromId));
    await tx.update(categoryRules).set({ categoryId: toId }).where(eq(categoryRules.categoryId, fromId));
    await tx.delete(categories).where(and(eq(categories.id, fromId)));
  });
}
