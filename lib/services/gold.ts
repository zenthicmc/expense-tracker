import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { accounts, goldHoldings, goldPrices, goldTrades, transactions } from "@/db/schema";
import type { Db } from "@/db/types";
import { formatDate } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { computePosition, formatGram, goldValue, OversoldError, priceAt, type GoldForm, type PricePoint, type TradeType } from "@/lib/gold";
import { normalizeDescription } from "@/lib/text";

export type HoldingInput = { name: string; form: GoldForm; brand: string | null; location: string | null };
export type HoldingSummary = HoldingInput & {
  id: string; archived: boolean;
  grams: number; cost: number; realized: number;
  price: PricePoint | null; value: number; unrealized: number;
  tradeCount: number;
};

export type TradeRow = {
  id: string; date: string; type: TradeType; grams: number; amount: number; fee: number; note: string | null;
  transaction: { id: string; date: string; amount: number; accountName: string; source: "manual" | "import" } | null;
};

/** Semua data emas sekaligus; jumlahnya kecil sehingga hitungan dilakukan di aplikasi. */
export async function loadGold(db: Db) {
  const [holdings, trades, prices] = await Promise.all([
    db.select().from(goldHoldings).orderBy(asc(goldHoldings.createdAt)),
    db.select().from(goldTrades).orderBy(asc(goldTrades.date), asc(goldTrades.createdAt)),
    db.select().from(goldPrices).orderBy(desc(goldPrices.date)),
  ]);
  return holdings.map((holding) => ({
    holding,
    trades: trades.filter((t) => t.holdingId === holding.id),
    prices: prices.filter((p) => p.holdingId === holding.id),
  }));
}
export type GoldData = Awaited<ReturnType<typeof loadGold>>;

export async function listHoldings(db: Db, today: string): Promise<HoldingSummary[]> {
  return (await loadGold(db)).map(({ holding: h, trades, prices }) => {
    const { grams, cost, realized } = computePosition(trades);
    const price = priceAt(prices, trades, today);
    const value = price ? goldValue(grams, price.perGram) : 0;
    return {
      id: h.id, name: h.name, form: h.form, brand: h.brand, location: h.location, archived: h.archivedAt !== null,
      grams, cost, realized, price, value, unrealized: price ? value - cost : 0, tradeCount: trades.length,
    };
  });
}

export async function listTrades(db: Db, holdingId: string): Promise<TradeRow[]> {
  const rows = await db.select({
    trade: goldTrades, txId: transactions.id, txDate: transactions.date, txAmount: transactions.amount, txSource: transactions.source, accountName: accounts.name,
  }).from(goldTrades)
    .leftJoin(transactions, eq(transactions.id, goldTrades.transactionId))
    .leftJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(eq(goldTrades.holdingId, holdingId))
    .orderBy(desc(goldTrades.date), desc(goldTrades.createdAt));
  return rows.map(({ trade: t, txId, txDate, txAmount, txSource, accountName }) => ({
    id: t.id, date: t.date, type: t.type, grams: t.grams, amount: t.amount, fee: t.fee, note: t.note,
    transaction: txId ? { id: txId, date: txDate!, amount: txAmount!, accountName: accountName!, source: txSource! } : null,
  }));
}

export async function listPrices(db: Db, holdingId: string) {
  return db.select({ date: goldPrices.date, pricePerGram: goldPrices.pricePerGram }).from(goldPrices)
    .where(eq(goldPrices.holdingId, holdingId)).orderBy(desc(goldPrices.date));
}

export type GoldTx = { id: string; date: string; amount: number; description: string; accountName: string };

/** Mutasi bertanda beli/jual emas yang beratnya belum dicatat. */
export async function unrecordedGoldTx(db: Db): Promise<GoldTx[]> {
  return db.select({ id: transactions.id, date: transactions.date, amount: transactions.amount, description: transactions.description, accountName: accounts.name })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(goldTrades, eq(goldTrades.transactionId, transactions.id))
    .where(and(eq(transactions.gold, true), isNull(goldTrades.id)))
    .orderBy(desc(transactions.date));
}

export async function saveHolding(db: Db, id: string | null, input: HoldingInput): Promise<string> {
  const rows = id
    ? await db.update(goldHoldings).set(input).where(eq(goldHoldings.id, id)).returning({ id: goldHoldings.id })
    : await db.insert(goldHoldings).values(input).returning({ id: goldHoldings.id });
  if (!rows.length) throw new UserError("Simpanan emas tidak ditemukan.");
  return rows[0].id;
}

export async function setHoldingArchived(db: Db, id: string, archived: boolean): Promise<void> {
  await db.update(goldHoldings).set({ archivedAt: archived ? new Date() : null }).where(eq(goldHoldings.id, id));
}

export async function deleteHolding(db: Db, id: string): Promise<void> {
  const [trade] = await db.select({ id: goldTrades.id }).from(goldTrades).where(eq(goldTrades.holdingId, id)).limit(1);
  if (trade) throw new UserError("Simpanan yang sudah punya transaksi hanya bisa diarsipkan.");
  await db.delete(goldHoldings).where(eq(goldHoldings.id, id));
}

export type TradeInput = {
  holdingId: string; type: TradeType; date: string; grams: number; amount: number; fee: number; note: string | null;
  /** Asal atau tujuan uangnya. */
  cash: { mode: "none" } | { mode: "existing"; transactionId: string } | { mode: "new"; accountId: string };
};

/** Memastikan emas yang dijual tidak pernah melebihi yang dimiliki pada tanggal mana pun. */
async function assertNotOversold(db: Db, holdingId: string) {
  const trades = await db.select().from(goldTrades).where(eq(goldTrades.holdingId, holdingId));
  try {
    computePosition(trades);
  } catch (error) {
    if (error instanceof OversoldError) {
      throw new UserError(`Penjualan tanggal ${formatDate(error.date)} melebihi emas yang dimiliki saat itu (${formatGram(error.available)}).`);
    }
    throw error;
  }
}

const lockHolding = async (db: Db, id: string) => {
  const [row] = await db.select({ id: goldHoldings.id, name: goldHoldings.name }).from(goldHoldings).where(eq(goldHoldings.id, id)).for("update");
  if (!row) throw new UserError("Simpanan emas tidak ditemukan.");
  return row;
};

export async function saveTrade(db: Db, id: string | null, input: TradeInput): Promise<void> {
  await db.transaction(async (tx) => {
    const holding = await lockHolding(tx, input.holdingId);
    let transactionId: string | null = null;
    if (input.cash.mode !== "none") {
      if (input.type === "opening") throw new UserError("Posisi awal tidak terhubung ke mutasi rekening.");
      const out = input.type === "buy";
      if (input.cash.mode === "new") {
        const total = out ? input.amount + input.fee : input.amount - input.fee;
        if (total <= 0) throw new UserError("Nominalnya harus lebih besar dari biayanya.");
        const description = `${out ? "Beli" : "Jual"} emas ${formatGram(input.grams)} (${holding.name})`;
        const [row] = await tx.insert(transactions).values({
          accountId: input.cash.accountId, date: input.date, amount: out ? -total : total, kind: "transfer", gold: true,
          categorySource: "manual", description, normDescription: normalizeDescription(description), source: "manual",
        }).returning({ id: transactions.id });
        transactionId = row.id;
      } else {
        const [row] = await tx.select({ id: transactions.id, amount: transactions.amount, gold: transactions.gold, usedBy: goldTrades.id })
          .from(transactions).leftJoin(goldTrades, eq(goldTrades.transactionId, transactions.id))
          .where(eq(transactions.id, input.cash.transactionId));
        if (!row?.gold || (row.usedBy && row.usedBy !== id) || row.amount < 0 !== out) {
          throw new UserError("Mutasi rekening itu tidak bisa dihubungkan.");
        }
        transactionId = row.id;
      }
    }
    const values = {
      holdingId: input.holdingId, type: input.type, date: input.date, grams: input.grams, amount: input.amount, fee: input.fee, note: input.note, transactionId,
    };
    if (id) {
      const rows = await tx.update(goldTrades).set(values).where(and(eq(goldTrades.id, id), eq(goldTrades.holdingId, input.holdingId))).returning({ id: goldTrades.id });
      if (!rows.length) throw new UserError("Transaksi emas tidak ditemukan.");
    } else {
      await tx.insert(goldTrades).values(values);
    }
    await assertNotOversold(tx, input.holdingId);
  });
}

/** `withTransaction` ikut menghapus mutasi rekening manualnya; mutasi dari e-statement tidak pernah dihapus. */
export async function deleteTrade(db: Db, id: string, withTransaction: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    const [trade] = await tx.select().from(goldTrades).where(eq(goldTrades.id, id));
    if (!trade) throw new UserError("Transaksi emas tidak ditemukan.");
    await lockHolding(tx, trade.holdingId);
    await tx.delete(goldTrades).where(eq(goldTrades.id, id));
    await assertNotOversold(tx, trade.holdingId);
    if (withTransaction && trade.transactionId) {
      await tx.delete(transactions).where(and(eq(transactions.id, trade.transactionId), eq(transactions.source, "manual")));
    }
  });
}

export async function savePrices(db: Db, date: string, prices: { holdingId: string; pricePerGram: number }[]): Promise<void> {
  if (!prices.length) return;
  await db.insert(goldPrices).values(prices.map((p) => ({ ...p, date })))
    .onConflictDoUpdate({ target: [goldPrices.holdingId, goldPrices.date], set: { pricePerGram: sql`excluded.price_per_gram` } });
}

export async function deletePrice(db: Db, holdingId: string, date: string): Promise<void> {
  await db.delete(goldPrices).where(and(eq(goldPrices.holdingId, holdingId), eq(goldPrices.date, date)));
}

/** Mutasi yang tidak lagi bertanda emas dilepas dari catatan emasnya. */
export async function unlinkNonGold(db: Db): Promise<void> {
  const stale = await db.select({ id: goldTrades.id }).from(goldTrades)
    .innerJoin(transactions, eq(transactions.id, goldTrades.transactionId)).where(eq(transactions.gold, false));
  if (stale.length) await db.update(goldTrades).set({ transactionId: null }).where(or(...stale.map((s) => eq(goldTrades.id, s.id))));
}
