/** Berat emas dihitung sebagai bilangan bulat dalam 0,0001 gram supaya selalu tepat. */

export const GOLD_FORMS = ["physical", "digital"] as const;
export type GoldForm = (typeof GOLD_FORMS)[number];
export const GOLD_FORM_LABEL: Record<GoldForm, string> = { physical: "Fisik", digital: "Digital" };

export const TRADE_TYPES = ["opening", "buy", "sell"] as const;
export type TradeType = (typeof TRADE_TYPES)[number];
export const TRADE_LABEL: Record<TradeType, string> = { opening: "Posisi awal", buy: "Beli", sell: "Jual" };

const SCALE = 10_000;

/** "1.2345" (format database) -> 12345 */
export function toGram(value: string): number {
  const match = /^(\d+)(?:\.(\d{1,4})0*)?$/.exec(value);
  if (!match) throw new Error("Berat tidak valid");
  const units = Number(match[1]) * SCALE + Number((match[2] ?? "").padEnd(4, "0"));
  if (!Number.isSafeInteger(units)) throw new Error("Berat tidak valid");
  return units;
}

export function gramToDb(units: number): string {
  if (!Number.isSafeInteger(units) || units < 0) throw new Error("Berat tidak valid");
  return `${Math.floor(units / SCALE)}.${String(units % SCALE).padStart(4, "0")}`;
}

/** 12500 -> "1,25 gram" */
export function formatGram(units: number): string {
  const whole = String(Math.floor(units / SCALE)).replace(/\B(?=(\d{3})+$)/g, ".");
  const fraction = String(units % SCALE).padStart(4, "0").replace(/0+$/, "");
  return `${whole}${fraction && `,${fraction}`} gram`;
}

/** Masukan pengguna: "1,25" atau "1.25". Titik dianggap desimal karena berat jarang mencapai ribuan gram. */
export function parseGram(text: string): number | null {
  const cleaned = text.replace(/gram|gr?$/i, "").trim().replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,4})?$/.test(cleaned)) return null;
  const units = toGram(cleaned);
  return units > 0 ? units : null;
}

/** a x b / c dengan pembulatan ke bilangan bulat terdekat, tanpa kehilangan ketelitian. */
function mulDiv(a: number, b: number, c: number): number {
  const product = BigInt(a) * BigInt(b);
  const divisor = BigInt(c);
  const half = divisor / BigInt(2);
  const rounded = product >= BigInt(0) ? (product + half) / divisor : (product - half) / divisor;
  const result = Number(rounded);
  if (!Number.isSafeInteger(result)) throw new Error("Nominal terlalu besar");
  return result;
}

export const goldValue = (units: number, pricePerGram: number) => mulDiv(units, pricePerGram, SCALE);
export const perGram = (amount: number, units: number) => (units > 0 ? mulDiv(amount, SCALE, units) : 0);

export type TradeLike = { date: string; type: TradeType; grams: number; amount: number; fee: number };
export type Position = { grams: number; cost: number; realized: number };

/** Urut tanggal; di tanggal yang sama pembelian dihitung sebelum penjualan. */
export function sortTrades<T extends TradeLike>(trades: T[]): T[] {
  return [...trades].sort((a, b) => a.date.localeCompare(b.date) || TRADE_TYPES.indexOf(a.type) - TRADE_TYPES.indexOf(b.type));
}

export class OversoldError extends Error {
  constructor(readonly date: string, readonly available: number) {
    super("oversold");
  }
}

/** Metode harga rata-rata: biaya beli menambah modal, biaya jual mengurangi hasil. */
export function computePosition(trades: TradeLike[]): Position {
  let grams = 0;
  let cost = 0;
  let realized = 0;
  for (const t of sortTrades(trades)) {
    if (t.type !== "sell") {
      grams += t.grams;
      cost += t.amount + t.fee;
      continue;
    }
    if (t.grams > grams) throw new OversoldError(t.date, grams);
    const soldCost = t.grams === grams ? cost : mulDiv(cost, t.grams, grams);
    realized += t.amount - t.fee - soldCost;
    grams -= t.grams;
    cost -= soldCost;
  }
  return { grams, cost, realized };
}

export type PriceLike = { date: string; pricePerGram: number };
export type PricePoint = { perGram: number; date: string; estimated: boolean };

/**
 * Harga terakhir yang berlaku pada tanggal itu. Bila belum pernah diisi, dipakai harga
 * transaksi terakhir dan ditandai perkiraan.
 */
export function priceAt(prices: PriceLike[], trades: TradeLike[], date: string): PricePoint | null {
  const price = prices.filter((p) => p.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (price) return { perGram: price.pricePerGram, date: price.date, estimated: false };
  const trade = sortTrades(trades).filter((t) => t.date <= date && t.amount > 0).at(-1);
  return trade ? { perGram: perGram(trade.amount, trade.grams), date: trade.date, estimated: true } : null;
}

export function valueAt(prices: PriceLike[], trades: TradeLike[], date: string): number {
  const { grams } = computePosition(trades.filter((t) => t.date <= date));
  const price = priceAt(prices, trades, date);
  return grams > 0 && price ? goldValue(grams, price.perGram) : 0;
}
