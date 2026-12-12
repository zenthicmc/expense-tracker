import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { categories, transactions, transactionSplits } from "@/db/schema";
import type { Db } from "@/db/types";
import { addMonths, periodRange } from "@/lib/dates";
import { toSen } from "@/lib/money";
import { accountChecks, type AccountCheck } from "./accounts";
import { effectiveAmount, effectiveCategory, notSplit } from "./transactions";

export type MonthFlow = { month: string; income: number; expense: number };
export type CategorySpend = { id: string | "none"; name: string; total: number; children: { id: string; name: string; total: number }[] };

export type Dashboard = {
  current: MonthFlow;
  previous: MonthFlow;
  trend: MonthFlow[];
  spending: CategorySpend[];
  uncategorized: number;
  unpaired: number;
  checks: AccountCheck[];
  hasTransactions: boolean;
};

/** Rasio tabungan dalam persen; null bila tidak ada pemasukan. */
export function savingsRate(f: Pick<MonthFlow, "income" | "expense">): number | null {
  return f.income > 0 ? ((f.income - f.expense) / f.income) * 100 : null;
}

/** Versi SQL dari periodOf(). startDay selalu bilangan 1-28 dari getSettings(). */
export function periodSql(startDay: number) {
  const shift = sql.raw(String(Math.trunc(startDay) - 1));
  const next = sql.raw(startDay > 15 ? "1" : "0");
  return sql<string>`to_char(date_trunc('month', ${transactions.date} - ${shift}) + ${next} * interval '1 month', 'YYYY-MM')`;
}

export async function monthlyFlow(db: Db, lastMonth: string, startDay = 1, months = 12): Promise<MonthFlow[]> {
  const monthOf = periodSql(startDay);
  const list = Array.from({ length: months }, (_, i) => addMonths(lastMonth, i - months + 1));
  const rows = await db.select({
    month: monthOf,
    income: sql<string>`coalesce(sum(${transactions.amount}) filter (where ${transactions.kind} = 'income'), 0)`,
    expense: sql<string>`coalesce(-sum(${transactions.amount}) filter (where ${transactions.kind} = 'expense'), 0)`,
  }).from(transactions)
    .where(and(gte(transactions.date, periodRange(list[0], startDay).from), lte(transactions.date, periodRange(lastMonth, startDay).to)))
    .groupBy(monthOf);
  const byMonth = new Map(rows.map((r) => [r.month, r]));
  return list.map((month) => ({ month, income: toSen(byMonth.get(month)?.income ?? 0), expense: toSen(byMonth.get(month)?.expense ?? 0) }));
}

export async function spendingByCategory(db: Db, month: string, startDay = 1): Promise<CategorySpend[]> {
  const { from, to } = periodRange(month, startDay);
  const rows = await db.select({
    id: categories.id, name: categories.name, parentId: categories.parentId,
    total: sql<string>`-sum(${effectiveAmount})`,
  }).from(transactions)
    .leftJoin(transactionSplits, eq(transactionSplits.transactionId, transactions.id))
    .leftJoin(categories, eq(categories.id, effectiveCategory))
    .where(and(eq(transactions.kind, "expense"), gte(transactions.date, from), lte(transactions.date, to)))
    .groupBy(categories.id, categories.name, categories.parentId);
  const names = new Map((await db.select({ id: categories.id, name: categories.name }).from(categories)).map((c) => [c.id, c.name]));

  const groups = new Map<string, CategorySpend>();
  for (const row of rows) {
    const total = toSen(row.total);
    const key = row.parentId ?? row.id ?? "none";
    const group = groups.get(key) ?? { id: key, name: key === "none" ? "Belum dikategorikan" : names.get(key)!, total: 0, children: [] };
    group.total += total;
    if (row.parentId && row.id) group.children.push({ id: row.id, name: row.name!, total });
    groups.set(key, group);
  }
  const largestFirst = (a: { total: number; name: string }, b: { total: number; name: string }) => b.total - a.total || a.name.localeCompare(b.name);
  const result = [...groups.values()].sort(largestFirst);
  for (const g of result) g.children.sort(largestFirst);
  return result;
}

export async function getDashboard(db: Db, month: string, startDay = 1): Promise<Dashboard> {
  const [trend, spending, checks, [counts]] = await Promise.all([
    monthlyFlow(db, month, startDay),
    spendingByCategory(db, month, startDay),
    accountChecks(db),
    db.select({
    total: sql<number>`count(*)::int`,
    uncategorized: sql<number>`(count(*) filter (where ${and(isNull(transactions.categoryId), inArray(transactions.kind, ["income", "expense"]), notSplit)}))::int`,
    unpaired: sql<number>`(count(*) filter (where ${and(eq(transactions.kind, "transfer"), isNull(transactions.transferGroupId), eq(transactions.gold, false))}))::int`,
    }).from(transactions),
  ]);
  return {
    current: trend[trend.length - 1],
    previous: trend[trend.length - 2],
    trend,
    spending,
    uncategorized: counts.uncategorized,
    unpaired: counts.unpaired,
    checks: checks.filter((c) => c.difference !== 0),
    hasTransactions: counts.total > 0,
  };
}
