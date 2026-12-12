import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "../db/schema";
import { seed } from "../db/seed";
import type { Db } from "../db/types";
import { reconcile, type StatementRow } from "../lib/import/types";
import * as acc from "../lib/services/accounts";
import * as cat from "../lib/services/categories";
import * as gold from "../lib/services/gold";
import * as imp from "../lib/services/imports";
import { netWorthSeries } from "../lib/services/networth";
import * as rep from "../lib/services/reports";
import * as rules from "../lib/services/rules";
import { getSettings, saveSettings } from "../lib/services/settings";
import { setSplits } from "../lib/services/splits";
import * as tx from "../lib/services/transactions";

const rp = (n: number) => n * 100;
let db: Db;

beforeAll(async () => {
  const d = drizzle(new PGlite(), { schema });
  await migrate(d, { migrationsFolder: "db/migrations" });
  db = d as unknown as Db;
});
beforeEach(async () => {
  await db.execute(sql`truncate app_settings, gold_holdings, gold_trades, gold_prices, transaction_splits, accounts, categories, category_rules, import_batches, transactions, import_changes, import_templates cascade`);
  await seed(db);
});

const account = (name: string, type: acc.AccountInput["type"] = "bank", openingBalance = 0, openingDate = "2026-01-01") =>
  acc.createAccount(db, { name, type, institution: null, last4: null, openingBalance, openingDate });
const spend = (accountId: string, date: string, amount: number, description = "", categoryId: string | null = null) =>
  tx.createTransaction(db, { kind: "expense", accountId, date, amount, categoryId, description, note: null, refund: false });
const balance = async (id: string) => (await acc.listAccounts(db)).find((a) => a.id === id)!.balance;
const category = async (name: string, kind = "expense") => (await cat.listCategories(db)).find((c) => c.name === name && c.kind === kind)!.id;

/** Meniru alur di browser: pratinjau, terima usulan bawaan, simpan. */
async function importRows(accountId: string, rows: StatementRow[], over: Partial<imp.CommitInput> = {}, decide?: (r: imp.CommitRow, p: imp.PreviewRow) => imp.CommitRow) {
  const preview = await imp.previewImport(db, accountId, "hash", { rows, opening: over.opening ?? null, periodStart: rows[0].date });
  const batchId = randomUUID();
  const commitRows = rows.map((r, i): imp.CommitRow => {
    const p = preview.rows[i];
    const base: imp.CommitRow = {
      ...r, action: p.match.status === "duplicate" ? "skip" : "insert", mergeId: null, kind: p.kind,
      categoryId: p.categoryId, categorySource: p.byRule ? "rule" : null, pairId: p.pairSuggested, gold: false,
    };
    return decide ? decide(base, p) : base;
  });
  const result = await imp.commitImport(db, {
    batchId, accountId, fileName: "a.pdf", fileHash: "hash", source: "bca-pdf", opening: null, closing: null,
    periodStart: rows[0].date, periodEnd: rows[rows.length - 1].date, useStatementOpening: false, confirmMismatch: false, mapping: null,
    ...over, rows: commitRows,
  });
  return { batchId, preview, result };
}
const snapshot = async () => ({
  accounts: await db.select().from(schema.accounts).orderBy(schema.accounts.id),
  transactions: await db.select().from(schema.transactions).orderBy(schema.transactions.id),
});

describe("kasus PRD bagian 2", () => {
  it("pengeluaran sebenarnya Rp 2.750.000, bukan Rp 8.250.000", async () => {
    const bca = await account("BCA", "bank", rp(20_000_000));
    const cc = await account("Kartu kredit", "credit_card", rp(-3_000_000));
    const gopay = await account("GoPay", "ewallet");
    await tx.createTransaction(db, { kind: "income", accountId: bca, date: "2026-12-01", amount: rp(15_000_000), categoryId: await category("Gaji", "income"), description: "Gaji", note: null, refund: false });
    await spend(cc, "2026-12-03", rp(2_400_000));
    await spend(gopay, "2026-12-04", rp(350_000));
    await tx.createTransaction(db, { kind: "transfer", accountId: bca, toAccountId: cc, date: "2026-12-05", amount: rp(3_000_000), description: "", note: null });
    await tx.createTransaction(db, { kind: "transfer", accountId: bca, toAccountId: gopay, date: "2026-12-05", amount: rp(500_000), description: "", note: null });
    await tx.createTransaction(db, { kind: "gold", side: "buy", accountId: bca, date: "2026-12-06", amount: rp(2_000_000), description: "", note: null });

    const d = await rep.getDashboard(db, "2026-12");
    expect(d.current).toEqual({ month: "2026-12", income: rp(15_000_000), expense: rp(2_750_000) });
    expect(rep.savingsRate(d.current)).toBeCloseTo(81.67, 1);
    expect(d.previous.expense).toBe(0);
    expect(d.unpaired).toBe(0);
    expect(await balance(bca)).toBe(rp(29_500_000));
    expect(await balance(cc)).toBe(rp(-2_400_000));
    expect(await balance(gopay)).toBe(rp(150_000));
    // Setiap angka dasbor sama dengan jumlah transaksi penyusunnya.
    expect((await tx.listTransactions(db, { kind: "expense", from: "2026-12-01", to: "2026-12-31" })).expense).toBe(rp(2_750_000));
  });
});

describe("transaksi", () => {
  it("pengembalian dana mengurangi pengeluaran kategori, induk menjumlahkan anak", async () => {
    const a = await account("A");
    const [food, coffee] = [await category("Makan"), await category("Kopi & jajan")];
    await spend(a, "2026-12-01", rp(100), "x", coffee);
    await spend(a, "2026-12-01", rp(50), "y", food);
    await tx.createTransaction(db, { kind: "expense", accountId: a, date: "2026-12-02", amount: rp(30), categoryId: coffee, description: "refund", note: null, refund: true });
    const d = await rep.getDashboard(db, "2026-12");
    expect(d.current).toMatchObject({ income: 0, expense: rp(120) });
    expect(d.spending).toEqual([{ id: food, name: "Makan", total: rp(120), children: [{ id: coffee, name: "Kopi & jajan", total: rp(70) }] }]);
    expect((await tx.listTransactions(db, { categoryId: food })).expense).toBe(rp(120));
  });

  it("kedua sisi transfer diubah dan dihapus bersama", async () => {
    const [a, b] = [await account("A"), await account("B")];
    const id = await tx.createTransaction(db, { kind: "transfer", accountId: a, toAccountId: b, date: "2026-12-01", amount: rp(10), description: "", note: null });
    await tx.updateManual(db, id, { kind: "transfer", accountId: a, toAccountId: b, date: "2026-12-02", amount: rp(25), description: "", note: null });
    expect([await balance(a), await balance(b)]).toEqual([rp(-25), rp(25)]);
    const { rows } = await tx.listTransactions(db, {});
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.date === "2026-12-02" && r.pairAccountName)).toBe(true);
    expect(await tx.deleteTransactions(db, [rows[0].id])).toBe(2);
    expect([await balance(a), await balance(b)]).toEqual([0, 0]);
  });

  it("pencarian aman dari karakter khusus dan nominal tersaring", async () => {
    const a = await account("A");
    await spend(a, "2026-12-01", rp(100), "diskon 50%");
    await spend(a, "2026-12-01", rp(200), "kopi");
    expect((await tx.listTransactions(db, { q: "%" })).total).toBe(1);
    expect((await tx.listTransactions(db, { q: "KOPI" })).total).toBe(1);
    expect((await tx.listTransactions(db, { min: rp(150) })).total).toBe(1);
    expect((await tx.listTransactions(db, { max: rp(150.5) })).total).toBe(1);
    expect((await tx.listTransactions(db, { categoryId: "none" })).total).toBe(2);
  });

  it("menolak klasifikasi yang tidak masuk akal", async () => {
    const [a, b] = [await account("A"), await account("B")];
    const id = await spend(a, "2026-12-01", rp(1));
    await expect(tx.classify(db, [id], { kind: "income", categoryId: null })).rejects.toThrow(/Uang keluar/);
    await expect(tx.classify(db, [id], { kind: "expense", categoryId: await category("Gaji", "income") })).rejects.toThrow(/tidak sesuai/);
    const t = await tx.createTransaction(db, { kind: "transfer", accountId: a, toAccountId: b, date: "2026-12-01", amount: 1, description: "", note: null });
    await expect(tx.classify(db, [id, t], { kind: "expense", categoryId: null })).rejects.toThrow(/pasangan/);
  });

  it("saldo awal mengabaikan mutasi sebelum tanggalnya", async () => {
    const a = await account("A", "bank", rp(1000), "2026-06-01");
    await spend(a, "2026-05-31", rp(400));
    await spend(a, "2026-06-01", rp(100));
    expect(await balance(a)).toBe(rp(900));
    expect(await acc.balanceAt(db, a, "2026-06-30")).toBe(rp(900));
  });

  it("rekening yang sudah dipakai tidak bisa dihapus", async () => {
    const a = await account("A");
    await spend(a, "2026-12-01", 1);
    await expect(acc.deleteAccount(db, a)).rejects.toThrow(/diarsipkan/);
    const b = await account("B");
    await acc.deleteAccount(db, b);
    expect(await acc.listAccounts(db)).toHaveLength(1);
  });
});

describe("kategori & aturan", () => {
  it("gabung kategori memindahkan transaksi dan aturan", async () => {
    const a = await account("A");
    const [from, to] = [await category("Pesan antar"), await category("Makan di luar")];
    await spend(a, "2026-12-01", rp(1), "x", from);
    await cat.mergeCategory(db, from, to);
    expect((await tx.listTransactions(db, { categoryId: to })).total).toBe(1);
    expect((await rules.listRules(db)).filter((r) => r.pattern === "GOFOOD")[0].categoryId).toBe(to);
    await expect(cat.mergeCategory(db, await category("Makan"), await category("Bensin"))).rejects.toThrow(/induk/);
    await expect(cat.createCategory(db, { name: "x", kind: "expense", parentId: to })).rejects.toThrow(/dua tingkat/);
  });

  it("aturan mengubah transaksi lama tetapi tidak menimpa pilihan manual", async () => {
    const a = await account("A");
    const [coffee, hobby] = [await category("Kopi & jajan"), await category("Hobi")];
    const open = await spend(a, "2026-12-01", rp(1), "KOPI KENANGAN");
    const manual = await spend(a, "2026-12-01", rp(1), "KOPI KENANGAN", hobby);
    const input: rules.RuleInput = { pattern: "kopi", accountId: null, direction: null, minAmount: null, maxAmount: null, setKind: "expense", categoryId: coffee };
    expect((await rules.affectedByRule(db, input, null)).map((t) => t.id)).toEqual([open]);
    expect(await rules.saveRule(db, input, null, true)).toEqual({ changed: 1 });
    const byId = Object.fromEntries((await tx.listTransactions(db, {})).rows.map((r) => [r.id, r.categoryId]));
    expect(byId).toEqual({ [open]: coffee, [manual]: hobby });
    const list = await rules.listRules(db);
    expect(list[0].pattern).toBe("kopi");
    await rules.moveRule(db, list[0].id, "down");
    expect((await rules.listRules(db))[1].pattern).toBe("kopi");
  });
});

describe("impor", () => {
  const rows: StatementRow[] = [
    { date: "2026-11-02", description: "QR GOFOOD", amount: rp(-50_000) },
    { date: "2026-11-05", description: "PARKIR", amount: rp(-5_000) },
    { date: "2026-11-05", description: "PARKIR", amount: rp(-5_000) },
    { date: "2026-11-25", description: "GAJI", amount: rp(1_000_000) },
  ];

  it("berkas yang sama dua kali menambah nol transaksi; kategori terisi dari aturan", async () => {
    const a = await account("BCA");
    const first = await importRows(a, rows, { opening: rp(100_000), closing: rp(1_040_000), useStatementOpening: true, periodStart: "2026-11-01", periodEnd: "2026-11-30" });
    expect(first.result).toEqual({ inserted: 4, merged: 0, skipped: 0 });
    expect(first.preview.suggestOpening).toBe("new_account");
    expect(await balance(a)).toBe(rp(1_040_000));
    expect(await acc.accountChecks(db)).toMatchObject([{ difference: 0 }]);
    expect((await tx.listTransactions(db, { categoryId: await category("Pesan antar") })).total).toBe(1);
    const second = await importRows(a, rows);
    expect(second.result).toEqual({ inserted: 0, merged: 0, skipped: 4 });
    expect(second.preview.sameFile).toBe(true);
    // Periode tumpang tindih dengan satu parkir tambahan.
    const third = await importRows(a, [...rows.slice(1, 3), rows[1]]);
    expect(third.result.inserted).toBe(1);
  });

  it("saldo tidak cocok harus dikonfirmasi; simpan ganda ditolak; gagal tidak menyisakan data", async () => {
    const a = await account("BCA");
    expect(reconcile({ opening: 0, closing: rp(1), rows }).status).toBe("belum_cocok");
    await expect(importRows(a, rows, { opening: 0, closing: rp(1) })).rejects.toThrow(/belum cocok/);
    const batchId = randomUUID();
    await importRows(a, rows, { opening: 0, closing: rp(1), confirmMismatch: true, batchId });
    await expect(importRows(a, rows, { batchId })).rejects.toThrow(/sudah tersimpan/);
    const before = await snapshot();
    const bad = rows.map((r) => ({ ...r, date: r.date.replace("-11-", "-10-") }));
    await expect(importRows(a, bad, {}, (r, p) => ({ ...r, kind: p.kind === "expense" ? "income" : p.kind }))).rejects.toThrow(/Uang keluar|uang keluar/);
    expect(await snapshot()).toEqual(before);
    expect(await imp.listImports(db)).toHaveLength(1);
  });

  it("batal impor memulihkan transaksi yang digabung, dipasangkan, dan saldo awal", async () => {
    const [a, b] = [await account("BCA", "bank", rp(7), "2026-11-20"), await account("GoPay", "ewallet")];
    const coffee = await category("Kopi & jajan");
    await spend(a, "2026-11-04", rp(5_000), "parkir mall", coffee);
    await tx.createTransaction(db, { kind: "income", accountId: b, date: "2026-11-03", amount: rp(50_000), categoryId: null, description: "topup", note: null, refund: false });
    const before = await snapshot();

    const { batchId, preview, result } = await importRows(
      a, rows, { opening: rp(1), closing: rp(940_001), useStatementOpening: true, periodStart: "2026-11-01", periodEnd: "2026-11-30" },
      (r, p) => (p.match.status === "manual" ? { ...r, action: "merge", mergeId: p.match.matchId } : r),
    );
    expect(result).toEqual({ inserted: 3, merged: 1, skipped: 0 });
    expect(preview.suggestOpening).toBe("older_statement");
    expect(preview.rows[0]).toMatchObject({ kind: "transfer" });
    const { rows: all } = await tx.listTransactions(db, {});
    expect(all.find((t) => t.note === "parkir mall")).toMatchObject({ description: "PARKIR", source: "import", categoryId: coffee, date: "2026-11-05" });
    expect(all.filter((t) => t.kind === "transfer").map((t) => t.pairAccountName).sort()).toEqual(["BCA", "GoPay"]);
    expect(await balance(a)).toBe(rp(940_001));
    // Yang digabung tidak lagi dianggap baru pada impor berikutnya.
    expect((await importRows(a, rows)).result.inserted).toBe(0);
    await imp.undoImport(db, (await imp.listImports(db))[0].batch.id);

    await imp.undoImport(db, batchId);
    expect(await snapshot()).toEqual(before);
  });

  it("menolak gabung atau pasangan yang tidak sah dari browser", async () => {
    const [a, b] = [await account("A"), await account("B")];
    const other = await spend(b, "2026-11-02", rp(50_000), "x");
    await expect(importRows(a, rows, {}, (r) => (r.amount === rp(-50_000) ? { ...r, action: "merge", mergeId: other } : r))).rejects.toThrow(/digabung/);
    await expect(importRows(a, rows, {}, (r) => (r.amount === rp(-50_000) ? { ...r, kind: "transfer", pairId: other } : r))).rejects.toThrow(/dipasangkan/);
  });

  it("pasangan belum diimpor bisa dipasangkan belakangan lalu dilepas", async () => {
    const [a, b] = [await account("A"), await account("B")];
    await importRows(a, [{ date: "2026-11-02", description: "TRF", amount: rp(-70) }], {}, (r) => ({ ...r, kind: "transfer", categorySource: "manual" }));
    expect((await rep.getDashboard(db, "2026-11")).unpaired).toBe(1);
    await tx.createTransaction(db, { kind: "income", accountId: b, date: "2026-11-03", amount: rp(70), categoryId: null, description: "masuk", note: null, refund: false });
    const [leg] = (await tx.listTransactions(db, { unpaired: true })).rows;
    const [option] = await tx.pairOptions(db, leg.id);
    await tx.pairTransactions(db, leg.id, option.id);
    const d = await rep.getDashboard(db, "2026-11");
    expect([d.unpaired, d.current.income, d.current.expense]).toEqual([0, 0, 0]);
    await expect(tx.updateManual(db, option.id, { kind: "income", accountId: b, date: "2026-11-03", amount: 1, categoryId: null, description: "", note: null, refund: false })).rejects.toThrow(/tidak bisa diubah/);
    await tx.unpairTransaction(db, leg.id);
    expect((await rep.getDashboard(db, "2026-11")).unpaired).toBe(2);
  });
});

describe("pecah transaksi", () => {
  it("laporan mengikuti pecahan dan tetap sama dengan daftar transaksi", async () => {
    const a = await account("A");
    const [food, coffee, daily, bills] = [await category("Makan"), await category("Kopi & jajan"), await category("Kebutuhan harian"), await category("Belanja")];
    const id = await spend(a, "2026-12-01", rp(100), "TOKOPEDIA");
    await spend(a, "2026-12-02", rp(40), "kopi", coffee);
    await setSplits(db, id, [{ categoryId: coffee, amount: rp(30) }, { categoryId: daily, amount: rp(70) }]);

    const d = await rep.getDashboard(db, "2026-12");
    expect(d.current.expense).toBe(rp(140));
    expect(d.uncategorized).toBe(0);
    expect(d.spending.map((s) => [s.name, s.total])).toEqual([["Belanja", rp(70)], ["Makan", rp(70)]]);
    for (const [categoryId, total, n] of [[food, rp(70), 2], [coffee, rp(70), 2], [bills, rp(70), 1]] as const) {
      const list = await tx.listTransactions(db, { categoryId });
      expect([list.expense, list.total, list.rows.length]).toEqual([total, n, n]);
    }
    const all = await tx.listTransactions(db, {});
    expect([all.total, all.expense]).toEqual([2, rp(140)]);
    expect(all.rows.find((r) => r.id === id)!.splits.map((s) => s.amount)).toEqual([rp(-70), rp(-30)]);
    expect((await tx.listTransactions(db, { categoryId: "none" })).total).toBe(0);
    expect(await balance(a)).toBe(rp(-140));
  });

  it("menolak pecahan yang salah dan tidak meninggalkan sisa", async () => {
    const a = await account("A");
    const [c1, c2, gaji] = [await category("Makan"), await category("Belanja"), await category("Gaji", "income")];
    const id = await spend(a, "2026-12-01", rp(100));
    const parts = (...p: [string, number][]) => p.map(([categoryId, n]) => ({ categoryId, amount: rp(n) }));
    await expect(setSplits(db, id, parts([c1, 30], [c2, 60]))).rejects.toThrow(/harus sama/);
    await expect(setSplits(db, id, parts([c1, 100]))).rejects.toThrow(/dua kategori/);
    await expect(setSplits(db, id, parts([c1, 50], [c1, 50]))).rejects.toThrow(/dua kali/);
    await expect(setSplits(db, id, parts([c1, 150], [c2, -50]))).rejects.toThrow(/lebih dari nol/);
    await expect(setSplits(db, id, parts([c1, 50], [gaji, 50]))).rejects.toThrow(/tidak sesuai/);
    expect((await tx.listTransactions(db, {})).rows[0].splits).toEqual([]);
  });

  it("pecahan bertahan saat catatan diubah, hilang saat nominal atau kategori diganti", async () => {
    const a = await account("A");
    const [c1, c2] = [await category("Makan"), await category("Belanja")];
    const id = await spend(a, "2026-12-01", rp(100), "x");
    const splits = async () => (await tx.listTransactions(db, {})).rows[0].splits.length;
    const split = () => setSplits(db, id, [{ categoryId: c1, amount: rp(40) }, { categoryId: c2, amount: rp(60) }]);
    const edit = (amount: number) => tx.updateManual(db, id, { kind: "expense", accountId: a, date: "2026-12-03", amount, categoryId: null, description: "y", note: "z", refund: false });
    await split();
    await edit(rp(100));
    expect(await splits()).toBe(2);
    await tx.classify(db, [id], { kind: "expense", categoryId: null }, "catatan");
    expect(await splits()).toBe(2);
    // Aturan otomatis tidak menimpa pecahan; gabung kategori ikut memindahkannya.
    expect(await rules.affectedByRule(db, { pattern: "y", accountId: null, direction: null, minAmount: null, maxAmount: null, setKind: "expense", categoryId: c1 }, null)).toHaveLength(0);
    await edit(rp(90));
    expect(await splits()).toBe(0);
    await edit(rp(100));
    await split();
    await tx.classify(db, [id], { kind: "expense", categoryId: c1 });
    expect(await splits()).toBe(0);
    await split();
    await setSplits(db, id, []);
    expect((await rep.getDashboard(db, "2026-12")).uncategorized).toBe(1);
  });
});

describe("portofolio emas", () => {
  const gram = (n: number) => n * 10_000;
  const holding = () => gold.saveHolding(db, null, { name: "Antam", form: "physical", brand: null, location: null });
  const trade = (holdingId: string, over: Partial<gold.TradeInput> = {}): gold.TradeInput =>
    ({ holdingId, type: "buy", date: "2026-11-10", grams: gram(10), amount: rp(20_000_000), fee: rp(50_000), note: null, cash: { mode: "none" }, ...over });

  it("beli dan jual lewat rekening: uang berpindah, arus kas tidak berubah", async () => {
    const a = await account("BCA", "bank", rp(50_000_000), "2026-11-01");
    const h = await holding();
    await gold.saveTrade(db, null, trade(h, { cash: { mode: "new", accountId: a } }));
    await gold.saveTrade(db, null, trade(h, { type: "sell", date: "2026-11-20", grams: gram(4), amount: rp(8_400_000), fee: 0, cash: { mode: "new", accountId: a } }));
    await gold.savePrices(db, "2026-11-25", [{ holdingId: h, pricePerGram: rp(2_000_000) }]);
    await gold.savePrices(db, "2026-11-25", [{ holdingId: h, pricePerGram: rp(2_080_000) }]);
    expect(await balance(a)).toBe(rp(50_000_000 - 20_050_000 + 8_400_000));
    expect(await gold.listHoldings(db, "2026-12-01")).toMatchObject([{
      grams: gram(6), cost: rp(12_030_000), realized: rp(380_000), value: rp(12_480_000), unrealized: rp(450_000), price: { estimated: false, date: "2026-11-25" },
    }]);
    const d = await rep.getDashboard(db, "2026-11");
    expect([d.current.income, d.current.expense, d.unpaired]).toEqual([0, 0, 0]);
    expect(await gold.unrecordedGoldTx(db)).toEqual([]);
  });

  it("menolak jual berlebih, termasuk akibat ubah atau hapus pembelian", async () => {
    const h = await holding();
    await gold.saveTrade(db, null, trade(h));
    await expect(gold.saveTrade(db, null, trade(h, { type: "sell", grams: gram(11) }))).rejects.toThrow(/melebihi emas/);
    await expect(gold.saveTrade(db, null, trade(h, { type: "sell", date: "2026-11-09", grams: gram(1) }))).rejects.toThrow(/9 Nov 2026/);
    await gold.saveTrade(db, null, trade(h, { type: "sell", date: "2026-11-12", grams: gram(8) }));
    const [, first] = await gold.listTrades(db, h);
    await expect(gold.deleteTrade(db, first.id, false)).rejects.toThrow(/melebihi/);
    await expect(gold.saveTrade(db, first.id, trade(h, { grams: gram(5) }))).rejects.toThrow(/melebihi/);
    expect(await gold.listTrades(db, h)).toHaveLength(2);
    await expect(gold.deleteHolding(db, h)).rejects.toThrow(/diarsipkan/);
  });

  it("menghubungkan mutasi yang sudah ada; satu mutasi hanya untuk satu catatan", async () => {
    const a = await account("BCA");
    const h = await holding();
    const id = await tx.createTransaction(db, { kind: "gold", side: "buy", accountId: a, date: "2026-11-10", amount: rp(20_050_000), description: "beli", note: null });
    expect((await gold.unrecordedGoldTx(db)).map((t) => t.id)).toEqual([id]);
    const cash = { mode: "existing" as const, transactionId: id };
    await expect(gold.saveTrade(db, null, trade(h, { type: "sell", cash }))).rejects.toThrow(/dihubungkan/);
    await gold.saveTrade(db, null, trade(h, { cash }));
    expect(await gold.unrecordedGoldTx(db)).toEqual([]);
    await expect(gold.saveTrade(db, null, trade(h, { cash }))).rejects.toThrow(/dihubungkan/);
    const [t] = await gold.listTrades(db, h);
    await gold.saveTrade(db, t.id, trade(h, { cash, note: "ubah" }));
    // Mutasi yang diubah jadi pengeluaran dilepas dari catatan emas.
    await tx.classify(db, [id], { kind: "expense", categoryId: null });
    expect((await gold.listTrades(db, h))[0].transaction).toBeNull();
  });

  it("hapus catatan bisa ikut menghapus mutasi manual", async () => {
    const a = await account("BCA");
    const h = await holding();
    await gold.saveTrade(db, null, trade(h, { cash: { mode: "new", accountId: a } }));
    await gold.deleteTrade(db, (await gold.listTrades(db, h))[0].id, true);
    expect(await balance(a)).toBe(0);
    await gold.deleteHolding(db, h);
    expect(await gold.listHoldings(db, "2026-12-01")).toEqual([]);
  });
});

describe("kekayaan bersih", () => {
  it("kas + emas - utang; transaksi lama yang dikoreksi ikut memperbaiki riwayat", async () => {
    const bank = await account("BCA", "bank", rp(1000), "2026-10-01");
    const cc = await account("CC", "credit_card", rp(-200), "2026-11-15");
    await spend(bank, "2026-10-20", rp(100));
    await spend(cc, "2026-12-01", rp(50));
    const h = await gold.saveHolding(db, null, { name: "A", form: "digital", brand: null, location: null });
    await gold.saveTrade(db, null, { holdingId: h, type: "opening", date: "2026-11-01", grams: 10_000, amount: rp(400), fee: 0, note: null, cash: { mode: "none" } });
    await gold.savePrices(db, "2026-12-05", [{ holdingId: h, pricePerGram: rp(500) }]);
    const series = () => netWorthSeries(db, "2026-12", 1, "2026-12-11");
    expect(await series()).toEqual([
      { month: "2026-10", date: "2026-10-31", cash: rp(900), gold: 0, debt: 0, total: rp(900) },
      { month: "2026-11", date: "2026-11-30", cash: rp(900), gold: rp(400), debt: rp(200), total: rp(1100) },
      { month: "2026-12", date: "2026-12-11", cash: rp(900), gold: rp(500), debt: rp(250), total: rp(1150) },
    ]);
    await spend(bank, "2026-10-21", rp(300));
    expect((await series()).map((p) => p.total)).toEqual([rp(600), rp(800), rp(850)]);
  });

  it("bulan mulai tanggal gajian berlaku di semua laporan", async () => {
    expect(await getSettings(db)).toEqual({ monthStartDay: 1 });
    await saveSettings(db, { monthStartDay: 25 });
    await saveSettings(db, { monthStartDay: 25 });
    const { monthStartDay } = await getSettings(db);
    const a = await account("A", "bank", 0, "2026-01-01");
    for (const [date, n] of [["2026-11-24", 1], ["2026-11-25", 10], ["2026-12-24", 100], ["2026-12-25", 1000]] as const) await spend(a, date, rp(n));
    const d = await rep.getDashboard(db, "2026-12", monthStartDay);
    expect([d.previous.expense, d.current.expense]).toEqual([rp(1), rp(110)]);
    expect(d.spending[0].total).toBe(rp(110));
    expect((await rep.monthlyFlow(db, "2027-01", 25)).at(-1)!.expense).toBe(rp(1000));
    expect((await netWorthSeries(db, "2026-12", 25, "2026-12-30")).at(-1)).toMatchObject({ date: "2026-12-24", total: rp(-111) });
  });
});

describe("periode impor terlewat", () => {
  it("dilaporkan per rekening", async () => {
    const a = await account("BCA");
    for (const m of ["09", "11"]) {
      await importRows(a, [{ date: `2026-${m}-02`, description: m, amount: rp(-1) }], { periodStart: `2026-${m}-01`, periodEnd: `2026-${m}-30` });
    }
    expect(await imp.importGaps(db)).toEqual([{ from: "2026-10-01", to: "2026-10-31", accountId: a, accountName: "BCA" }]);
  });
});

describe("keamanan tabel", () => {
  it("RLS aktif di semua tabel", async () => {
    const r = (await db.execute(sql`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and relkind = 'r' and not relrowsecurity`)) as unknown as { rows: unknown[] };
    expect(r.rows).toEqual([]);
  });
});
