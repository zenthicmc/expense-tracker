import { and, eq, gte, sql } from "drizzle-orm";
import { accounts, transactions } from "@/db/schema";
import type { Db } from "@/db/types";
import { addMonths, periodRange } from "@/lib/dates";
import { valueAt } from "@/lib/gold";
import { toSen } from "@/lib/money";
import { isDebtType } from "@/lib/types";
import { loadGold, type GoldData } from "./gold";
import { periodSql } from "./reports";

export type WorthPoint = { month: string; date: string; cash: number; gold: number; debt: number; total: number };

/**
 * Kekayaan bersih di akhir tiap bulan, selalu dihitung ulang dari transaksi dan riwayat harga.
 * Rekening mulai dihitung sejak tanggal saldo awalnya; sebelum itu saldonya memang tidak diketahui.
 */
export async function netWorthSeries(db: Db, lastMonth: string, startDay: number, today: string, months = 12): Promise<WorthPoint[]> {
  const period = periodSql(startDay);
  const [accountRows, sums, gold]: [(typeof accounts.$inferSelect)[], { accountId: string; month: string; total: string }[], GoldData] = await Promise.all([
    db.select().from(accounts),
    db.select({ accountId: transactions.accountId, month: period, total: sql<string>`sum(${transactions.amount})` })
      .from(transactions).innerJoin(accounts, and(eq(accounts.id, transactions.accountId), gte(transactions.date, accounts.openingDate)))
      .groupBy(transactions.accountId, period),
    loadGold(db),
  ]);

  const firstDates = [...accountRows.map((a) => a.openingDate), ...gold.flatMap((g) => g.trades.map((t) => t.date))].sort();
  return Array.from({ length: months }, (_, i) => addMonths(lastMonth, i - months + 1)).flatMap((month) => {
    const end = periodRange(month, startDay).to;
    if (!firstDates.length || end < firstDates[0]) return [];
    let cash = 0;
    let debt = 0;
    for (const a of accountRows) {
      if (a.openingDate > end) continue;
      const balance = sums.reduce((s, r) => (r.accountId === a.id && r.month <= month ? s + toSen(r.total) : s), a.openingBalance);
      if (isDebtType(a.type)) debt -= balance;
      else cash += balance;
    }
    const date = end < today ? end : today;
    const goldValue = gold.reduce((s, g) => s + valueAt(g.prices, g.trades, date), 0);
    return [{ month, date, cash, gold: goldValue, debt, total: cash + goldValue - debt }];
  });
}
