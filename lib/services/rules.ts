import { and, asc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { accounts, categories, categoryRules, transactions } from "@/db/schema";
import type { Db } from "@/db/types";
import { UserError } from "@/lib/errors";
import { firstMatch, type RuleLike } from "@/lib/rules";

export type RuleRow = RuleLike & { id: string; priority: number; accountName: string | null; categoryName: string | null };
export type RuleInput = RuleLike;

export async function listRules(db: Db): Promise<RuleRow[]> {
  return db.select({
    id: categoryRules.id, priority: categoryRules.priority, pattern: categoryRules.pattern, accountId: categoryRules.accountId,
    direction: categoryRules.direction, minAmount: categoryRules.minAmount, maxAmount: categoryRules.maxAmount,
    setKind: categoryRules.setKind, categoryId: categoryRules.categoryId,
    accountName: accounts.name, categoryName: categories.name,
  }).from(categoryRules)
    .leftJoin(accounts, eq(accounts.id, categoryRules.accountId))
    .leftJoin(categories, eq(categories.id, categoryRules.categoryId))
    .orderBy(asc(categoryRules.priority), asc(categoryRules.createdAt));
}

async function validate(db: Db, input: RuleInput) {
  if (input.setKind === "transfer") {
    if (input.categoryId) throw new UserError("Transfer tidak memakai kategori.");
    return;
  }
  if (!input.categoryId) throw new UserError("Pilih kategori untuk aturan ini.");
  const [c] = await db.select({ kind: categories.kind }).from(categories).where(eq(categories.id, input.categoryId));
  if (c?.kind !== input.setKind) throw new UserError("Kategori tidak sesuai dengan jenis transaksi.");
}

export type AffectedTx = { id: string; date: string; amount: number; description: string; accountName: string };

/**
 * Transaksi lama yang akan berubah bila aturan ini berlaku. Pilihan manual, pasangan transfer,
 * dan penyesuaian saldo tidak pernah ikut berubah.
 */
export async function affectedByRule(db: Db, input: RuleInput, ruleId: string | null): Promise<AffectedTx[]> {
  const saved = await listRules(db);
  const draft: RuleLike & { draft?: true } = { ...input, draft: true };
  // Aturan baru selalu di urutan teratas; aturan lama dinilai di urutannya sendiri.
  const ordered: (RuleLike & { draft?: true })[] = ruleId ? saved.map((r) => (r.id === ruleId ? draft : r)) : [draft, ...saved];
  const candidates = await db.select({
    id: transactions.id, date: transactions.date, amount: transactions.amount, description: transactions.description,
    accountId: transactions.accountId, accountName: accounts.name, kind: transactions.kind, categoryId: transactions.categoryId,
  }).from(transactions).innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(and(
      ne(transactions.kind, "adjustment"), isNull(transactions.transferGroupId), eq(transactions.gold, false),
      or(isNull(transactions.categorySource), eq(transactions.categorySource, "rule")),
    ))
    .orderBy(asc(transactions.date));
  return candidates
    .filter((t) => firstMatch(ordered, t) === draft && (t.kind !== input.setKind || t.categoryId !== input.categoryId))
    .map(({ id, date, amount, description, accountName }) => ({ id, date, amount, description, accountName }));
}

export async function saveRule(db: Db, input: RuleInput, ruleId: string | null, applyToOld: boolean): Promise<{ changed: number }> {
  return db.transaction(async (tx) => {
    await validate(tx, input);
    const affected = applyToOld ? await affectedByRule(tx, input, ruleId) : [];
    if (ruleId) {
      const rows = await tx.update(categoryRules).set(input).where(eq(categoryRules.id, ruleId)).returning({ id: categoryRules.id });
      if (!rows.length) throw new UserError("Aturan tidak ditemukan.");
    } else {
      const [first] = await tx.select({ p: categoryRules.priority }).from(categoryRules).orderBy(asc(categoryRules.priority)).limit(1);
      await tx.insert(categoryRules).values({ ...input, priority: (first?.p ?? 10) - 10 });
    }
    if (affected.length) {
      await tx.update(transactions)
        .set({ kind: input.setKind, categoryId: input.categoryId, categorySource: "rule" })
        .where(inArray(transactions.id, affected.map((t) => t.id)));
    }
    return { changed: affected.length };
  });
}

export async function deleteRule(db: Db, id: string): Promise<void> {
  await db.delete(categoryRules).where(eq(categoryRules.id, id));
}

export async function moveRule(db: Db, id: string, direction: "up" | "down"): Promise<void> {
  await db.transaction(async (tx) => {
    const rules = await listRules(tx);
    const i = rules.findIndex((r) => r.id === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= rules.length) return;
    [rules[i], rules[j]] = [rules[j], rules[i]];
    for (const [index, rule] of rules.entries()) {
      await tx.update(categoryRules).set({ priority: (index + 1) * 10 }).where(eq(categoryRules.id, rule.id));
    }
  });
}
