import { describe, expect, it } from "vitest";
import { computePosition, formatGram, goldValue, gramToDb, OversoldError, parseGram, priceAt, toGram, valueAt, type TradeLike } from "../lib/gold";
import { findGaps } from "../lib/import/gaps";

const rp = (n: number) => n * 100;
const g = (n: number) => Math.round(n * 10_000);
const buy = (date: string, grams: number, amount: number, fee = 0): TradeLike => ({ date, type: "buy", grams: g(grams), amount: rp(amount), fee: rp(fee) });
const sell = (date: string, grams: number, amount: number, fee = 0): TradeLike => ({ ...buy(date, grams, amount, fee), type: "sell" });

describe("emas", () => {
  it("kasus PRD bagian 5.6", () => {
    const trades = [buy("2026-01-01", 10, 20_000_000, 50_000), sell("2026-02-01", 4, 8_400_000)];
    expect(computePosition(trades.slice(0, 1))).toEqual({ grams: g(10), cost: rp(20_050_000), realized: 0 });
    const p = computePosition(trades);
    expect(p).toEqual({ grams: g(6), cost: rp(12_030_000), realized: rp(380_000) });
    expect(goldValue(p.grams, rp(2_080_000)) - p.cost).toBe(rp(450_000));
  });

  it("menjual habis tidak menyisakan modal, walau pembagiannya tidak bulat", () => {
    const p = computePosition([buy("2026-01-01", 3, 10_000), sell("2026-01-02", 1, 4_000), sell("2026-01-03", 1, 4_000), sell("2026-01-04", 1, 4_000)]);
    expect(p).toEqual({ grams: 0, cost: 0, realized: rp(2_000) });
  });

  it("menolak penjualan berlebih pada tanggal itu, urutan catat tidak berpengaruh", () => {
    expect(() => computePosition([sell("2026-01-01", 1, 1), buy("2026-01-02", 5, 5)])).toThrow(OversoldError);
    expect(computePosition([sell("2026-01-01", 1, 1), buy("2026-01-01", 1, 1)]).grams).toBe(0);
  });

  it("harga berlaku sampai diganti; tanpa harga memakai harga beli", () => {
    const trades = [buy("2026-01-10", 2, 4_000_000)];
    const prices = [{ date: "2026-02-01", pricePerGram: rp(2_100_000) }, { date: "2026-03-01", pricePerGram: rp(2_200_000) }];
    expect(priceAt(prices, trades, "2026-01-05")).toBeNull();
    expect(priceAt(prices, trades, "2026-01-20")).toEqual({ perGram: rp(2_000_000), date: "2026-01-10", estimated: true });
    expect(priceAt(prices, trades, "2026-02-28")).toEqual({ perGram: rp(2_100_000), date: "2026-02-01", estimated: false });
    expect([valueAt(prices, trades, "2026-01-01"), valueAt(prices, trades, "2026-03-05")]).toEqual([0, rp(4_400_000)]);
  });

  it("berat dan masukan", () => {
    for (const s of ["0.0001", "1.2500", "1000.0000"]) expect(gramToDb(toGram(s))).toBe(s);
    expect([parseGram("1,25"), parseGram("1.25 gram"), parseGram("10 g"), parseGram("0"), parseGram("1,23456"), parseGram("abc")]).toEqual([12500, 12500, 100000, null, null, null]);
    expect([formatGram(12500), formatGram(100000), formatGram(1)]).toEqual(["1,25 gram", "10 gram", "0,0001 gram"]);
    // Jauh melebihi batas aman bilangan biasa di tengah hitungan.
    expect(goldValue(g(100_000), rp(3_000_000))).toBe(rp(300_000_000_000));
  });
});

describe("periode e-statement terlewat", () => {
  const p = (start: string, end: string, exact = true) => ({ start, end, exact });
  it("hanya celah yang sebenarnya", () => {
    expect(findGaps([])).toEqual([]);
    expect(findGaps([p("2026-12-01", "2026-12-10"), p("2026-11-01", "2026-11-30")])).toEqual([]);
    expect(findGaps([p("2026-10-01", "2026-10-31"), p("2026-12-01", "2026-12-31")])).toEqual([{ from: "2026-11-01", to: "2026-11-30" }]);
    // Berkas pendek di dalam berkas panjang tidak menimbulkan celah palsu.
    expect(findGaps([p("2026-01-01", "2026-06-30"), p("2026-02-01", "2026-02-10"), p("2026-07-01", "2026-07-31")])).toEqual([]);
    // CSV: 28 Jan ke 3 Feb bukan celah, tetapi Jan ke Apr iya.
    expect(findGaps([p("2026-01-03", "2026-01-28", false), p("2026-02-03", "2026-02-27", false)])).toEqual([]);
    expect(findGaps([p("2026-01-03", "2026-01-28", false), p("2026-04-02", "2026-04-27", false)])).toHaveLength(1);
  });
});
