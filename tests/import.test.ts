import { describe, expect, it } from "vitest";
import { isBcaStatement, parseBca, type Line } from "../lib/import/bca";
import { isMandiriStatement, parseMandiri } from "../lib/import/mandiri";
import { mentionsOwnAccount } from "../lib/import/own-account";
import { classifyRows, findPairs, type ExistingTx } from "../lib/import/classify";
import { detectNumberFormat, guessMapping, parseAmount, parseDate, parseTable } from "../lib/import/table";
import { reconcile } from "../lib/import/types";
import { firstMatch, type RuleLike } from "../lib/rules";
import { normalizeDescription, suggestPattern } from "../lib/text";

const w = (t: string) => t.length * 5;
/** Teks rata kiri di x. */
const L = (x: number, text: string) => ({ x, w: w(text), text });
/** Teks rata kanan berakhir di x, seperti kolom nominal. */
const R = (x: number, text: string) => ({ x: x - w(text), w: w(text), text });
const header: Line = [L(40, "TANGGAL"), L(95, "KETERANGAN"), L(315, "CBG"), L(390, "MUTASI"), L(520, "SALDO")];

// Contoh buatan yang meniru tata letak e-statement BCA; bukan data asli.
function bcaPages(): Line[][] {
  return [
    [
      [L(40, "REKENING TAHAPAN")],
      [L(330, "PERIODE"), L(400, ":"), L(410, "JANUARI 2026")],
      header,
      [L(40, "01/01"), L(95, "SALDO AWAL"), R(560, "1,000,000.00")],
      [L(40, "02/01"), L(95, "TRSF E-BANKING DB"), L(200, "0201/FTFVA/WS95031"), R(440, "150,000.00"), L(445, "DB")],
      [L(200, "100000.00")],
      [L(200, "GOFOOD JAKARTA")],
      [L(40, "02/01"), L(95, "BIAYA ADM"), L(315, "0998"), R(440, "15,000.00 DB"), R(560, "835,000.00")],
      [L(200, "Bersambung ke Halaman berikut")],
      [L(40, "CATATAN:")],
    ],
    [
      [L(330, "PERIODE"), L(400, ":"), L(410, "JANUARI 2026")],
      header,
      [L(40, "25/01 KR OTOMATIS"), L(200, "GAJI"), L(315, "0938"), R(440, "15,000,000.00"), R(560, "15,835,000.00")],
      [L(200, "PT CONTOH")],
      [L(40, "31/01"), L(95, "BUNGA"), R(440, "1,234.56"), R(560, "15,836,234.56")],
      [L(40, "SALDO AWAL"), L(120, ":"), R(220, "1,000,000.00")],
      [L(40, "MUTASI CR"), L(120, ":"), R(220, "15,001,234.56"), L(250, "2")],
      [L(40, "MUTASI DB"), L(120, ":"), R(220, "165,000.00"), L(250, "2")],
      [L(40, "SALDO AKHIR"), L(120, ":"), R(220, "15,836,234.56")],
    ],
  ];
}

describe("PDF BCA", () => {
  it("membaca transaksi, arah, baris lanjutan, dan saldo", () => {
    const pages = bcaPages();
    expect(isBcaStatement(pages)).toBe(true);
    const s = parseBca(pages);
    expect(s.warnings).toEqual([]);
    expect(s.rows).toEqual([
      { date: "2026-01-02", description: "TRSF E-BANKING DB 0201/FTFVA/WS95031 100000.00 GOFOOD JAKARTA", amount: -15000000 },
      { date: "2026-01-02", description: "BIAYA ADM", amount: -1500000 },
      { date: "2026-01-25", description: "KR OTOMATIS GAJI PT CONTOH", amount: 1500000000 },
      { date: "2026-01-31", description: "BUNGA", amount: 123456 },
    ]);
    expect(reconcile(s)).toEqual({ status: "cocok", difference: 0 });
    expect([s.periodStart, s.periodEnd]).toEqual(["2026-01-01", "2026-01-31"]);
  });

  it("baris yang hilang ketahuan dari saldo", () => {
    const pages = bcaPages();
    pages[0].splice(7, 1);
    const s = parseBca(pages);
    expect(reconcile(s)).toEqual({ status: "belum_cocok", difference: -1500000 });
    expect(s.warnings.join()).toContain("tidak cocok");
  });

  it("menolak PDF lain", () => expect(isBcaStatement([[[L(0, "Tagihan listrik")]]])).toBe(false));
});

// Meniru tata letak Excel Mandiri (kolom tergabung, baris jam, judul dua bahasa); bukan data asli.
function mandiriTable(): string[][] {
  const row = (cells: Record<number, string>) => Array.from({ length: 25 }, (_, i) => cells[i] ?? "");
  return [
    row({ 0: "e-Statement" }),
    row({ 0: "Nama/Name", 5: ":", 6: "CONTOH", 11: "Periode/Period", 12: ":    ", 13: "01 Dec 2026 - 10 Dec 2026" }),
    row({ 0: "Tabungan NOW IDR", 16: "Saldo Awal/Initial Balance", 21: "1.000.000,08" }),
    row({ 16: "Dana Masuk/Incoming Transactions", 21: "350.000,00" }),
    row({ 0: "Nomor Rekening/Account Number", 8: ":", 9: "1230000004321", 16: "Dana Keluar/Outgoing Transactions", 21: "202.500,00" }),
    row({ 16: "Saldo Akhir/Closing Balance", 21: "1.147.500,08" }),
    row({ 1: "No", 4: "Tanggal", 7: "Keterangan", 15: "Dana Masuk (IDR)", 18: "Dana Keluar (IDR)", 21: "Saldo (IDR)" }),
    row({ 1: "No", 4: "Date", 7: "Remarks", 15: "Incoming Transactions (IDR)", 18: "Outgoing Transactions (IDR)", 21: "Balance (IDR)" }),
    row({ 0: "1.00", 4: "02 Dec 2026", 7: "Transfer antar Mandiri\nDARI CONTOH", 15: "350.000,00", 21: "1.350.000,08" }),
    row({ 4: "18:54:02 WIB" }),
    row({ 0: "2.00", 4: "03 Dec 2026", 7: "Biaya transfer BI Fast", 18: "2.500,00", 21: "1.347.500,08" }),
    row({ 4: "19:01:51 WIB" }),
    row({ 0: "3.00", 4: "09 Dec 2026", 7: "Transfer ke BANK MANDIRI\nCONTOH 1380000003112", 18: "200.000,00", 21: "1.147.500,08" }),
    row({ 4: "09:14:30 WIB" }),
    row({ 7: "PT Bank Mandiri (Persero) Tbk. berizin dan diawasi", 19: "Mandiri Call 14000" }),
  ];
}

describe("Excel Mandiri", () => {
  it("terisi otomatis: transaksi, saldo, periode, dan rekening", () => {
    const table = mandiriTable();
    expect(isMandiriStatement(table)).toBe(true);
    const s = parseMandiri(table);
    expect(s.warnings).toEqual([]);
    expect(s.rows).toEqual([
      { date: "2026-12-02", description: "Transfer antar Mandiri DARI CONTOH", amount: 35000000 },
      { date: "2026-12-03", description: "Biaya transfer BI Fast", amount: -250000 },
      { date: "2026-12-09", description: "Transfer ke BANK MANDIRI CONTOH 1380000003112", amount: -20000000 },
    ]);
    expect(reconcile(s)).toEqual({ status: "cocok", difference: 0 });
    expect([s.opening, s.periodStart, s.periodEnd, s.accountLast4]).toEqual([100000008, "2026-12-01", "2026-12-10", "4321"]);
  });

  it("baris hilang atau rusak ketahuan", () => {
    const missing = mandiriTable();
    missing.splice(10, 1);
    expect(reconcile(parseMandiri(missing)).status).toBe("belum_cocok");
    expect(parseMandiri(missing).warnings).toHaveLength(2);
    const broken = mandiriTable();
    broken[10][4] = "??";
    expect(parseMandiri(broken).warnings.join()).toContain("nomor 2");
  });

  it("menolak berkas lain atau banyak rekening", () => {
    expect(isMandiriStatement([["Tanggal", "Keterangan", "Debit", "Kredit", "Saldo"]])).toBe(false);
    const two = mandiriTable();
    two.push(["Nomor Rekening/Account Number", ":", "999"]);
    expect(() => parseMandiri(two)).toThrow(/lebih dari satu/);
  });

  it("mengenali transfer ke rekening sendiri", () => {
    expect(mentionsOwnAccount("Transfer ke BANK MANDIRI CONTOH 1380000003112", ["3112"])).toBe(true);
    expect(mentionsOwnAccount("Transfer ke BANK MANDIRI ORANG LAIN 1370000000001", ["3112"])).toBe(false);
    expect(mentionsOwnAccount("Pembayaran QR ke TOKO 612400003112", ["3112"])).toBe(false);
    expect(mentionsOwnAccount("Biaya transfer 1380000003112", ["3112"])).toBe(false);
  });
});

describe("CSV/Excel", () => {
  it("format angka dan tanggal", () => {
    expect(detectNumberFormat(["1.234", "1.234,56"])).toBe("dot");
    expect(detectNumberFormat(["1,234", "1,234.56"])).toBe("comma");
    expect(detectNumberFormat(["15.000"])).toBe("dot");
    expect(detectNumberFormat(["15000.00"])).toBe("comma");
    expect(parseAmount("Rp 15.000", "dot")?.value).toBe(1500000);
    expect(parseAmount("(1,500.00)", "comma")?.value).toBe(-150000);
    expect(parseAmount("100,000.00 DB", "comma")).toEqual({ value: 10000000, marker: "out" });
    expect(parseDate("05/12", "dmy", 2026)).toBe("2026-12-05");
    expect(parseDate("05/12", "dmy", null)).toBeNull();
    expect(parseDate("5 Des 2026 14:20", "dmy", null)).toBe("2026-12-05");
    expect(parseDate("2026-12-05T10:00", "dmy", null)).toBe("2026-12-05");
    expect(parseDate("12/05/2026", "mdy", null)).toBe("2026-12-05");
    expect(parseDate("31/02/2026", "dmy", null)).toBeNull();
  });

  it("kolom debit/kredit terpisah, urutan terbaru dulu", () => {
    const table = [
      ["Nomor rekening", "xxxx"], [""],
      ["Tanggal", "Keterangan", "Debit", "Kredit", "Saldo"],
      ["03/02/2026", "Makan", "50.000,00", "", "950.000,00"],
      ["01/02/2026", "Gaji", "", "1.000.000,00", "1.000.000,00"],
      ["", "Total", "50.000,00", "1.000.000,00", ""],
    ];
    const s = parseTable(table, guessMapping(table));
    expect(s.rows.map((r) => r.amount)).toEqual([100000000, -5000000]);
    expect(s.opening).toBe(0);
    expect(reconcile(s).status).toBe("cocok");
    expect(s.warnings).toHaveLength(1);
  });

  it("akhiran DB/CR ala KlikBCA", () => {
    const table = [
      ["Tanggal", "Keterangan", "Cabang", "Jumlah", "Saldo"],
      ["'05/01", "SETORAN", "0", "100,000.00 CR", "600,000.00"],
      ["'06/01", "TARIKAN ATM", "0", "50,000.00 DB", "550,000.00"],
      ["PEND", "QR", "0", "10,000.00 DB", ""],
    ];
    const m = guessMapping(table);
    expect(m.mode).toBe("marker");
    expect(() => parseTable(table, m)).toThrow(/tahun/);
    const s = parseTable(table, { ...m, year: 2026 });
    expect(s.rows.map((r) => r.amount)).toEqual([10000000, -5000000]);
  });

  it("kartu kredit: tanda dibalik; berkas tanpa saldo tidak bisa dicek", () => {
    const table = [["Date", "Description", "Amount"], ["2026-01-05", "TOKO A", "250000"], ["2026-01-09", "PEMBAYARAN", "-250000"]];
    const s = parseTable(table, guessMapping(table, true));
    expect(s.rows.map((r) => r.amount)).toEqual([-25000000, 25000000]);
    expect(reconcile(s).status).toBe("tidak_bisa_dicek");
  });

  it("arah nominal yang tidak jelas dilewati, bukan ditebak", () => {
    const table = [["Tanggal", "Keterangan", "Nominal", "Tipe"], ["2026-01-05", "A", "1000", "DB"], ["2026-01-06", "B", "1000", "?"]];
    const s = parseTable(table, guessMapping(table));
    expect(s.rows).toHaveLength(1);
    expect(s.warnings).toHaveLength(1);
  });
});

describe("duplikat", () => {
  const row = (date: string, amount: number, description = "PARKIR") => ({ date, amount, description });
  const old = (id: string, date: string, amount: number, d = "PARKIR", source: ExistingTx["source"] = "import"): ExistingTx =>
    ({ id, date, amount, normDescription: normalizeDescription(d), source });

  it("hanya kelebihan yang dianggap baru", () => {
    const r = classifyRows([row("2026-01-05", -500000), row("2026-01-05", -500000)], [old("a", "2026-01-05", -500000)]);
    expect(r.map((x) => x.status)).toEqual(["duplicate", "new"]);
  });
  it("berkas sama dua kali = nol baru", () => {
    const rows = [row("2026-01-05", -5, "A  b"), row("2026-01-06", -5, "C")];
    const r = classifyRows(rows, rows.map((x, i) => old(String(i), x.date, x.amount, x.description)));
    expect(r.every((x) => x.status === "duplicate")).toBe(true);
  });
  it("deskripsi beda minta keputusan; yang persis didahulukan", () => {
    const r = classifyRows([row("2026-01-05", -5, "X"), row("2026-01-05", -5, "Y")], [old("y", "2026-01-05", -5, "Y"), old("z", "2026-01-05", -5, "Z")]);
    expect(r).toEqual([{ status: "similar", matchId: "z" }, { status: "duplicate", matchId: "y" }]);
  });
  it("catatan manual dalam 3 hari", () => {
    const m = old("m", "2026-01-05", -5, "kopi", "manual");
    expect(classifyRows([row("2026-01-08", -5)], [m])[0].status).toBe("manual");
    expect(classifyRows([row("2026-01-09", -5)], [m])[0].status).toBe("new");
  });
});

describe("transfer & aturan", () => {
  it("mengusulkan hanya bila tunggal", () => {
    const others = [{ id: "x", date: "2026-01-06", amount: 100 }];
    expect(findPairs([{ date: "2026-01-05", amount: -100 }], others)[0].suggested).toBe("x");
    expect(findPairs([{ date: "2026-01-05", amount: -100 }, { date: "2026-01-06", amount: -100 }], others).map((p) => p.suggested)).toEqual([null, null]);
    expect(findPairs([{ date: "2026-01-05", amount: -100 }], [...others, { id: "y", date: "2026-01-04", amount: 100 }])[0]).toMatchObject({ suggested: null });
    expect(findPairs([{ date: "2026-01-01", amount: -100 }], others)[0].candidates).toEqual([]);
  });
  it("aturan pertama yang cocok menang", () => {
    const rule = (p: Partial<RuleLike> & { id: string }) => ({ pattern: "GRAB", accountId: null, direction: null, minAmount: null, maxAmount: null, setKind: "expense" as const, categoryId: null, ...p });
    const rules = [rule({ id: "food", pattern: "grabfood" }), rule({ id: "big", minAmount: 1000 }), rule({ id: "ride", direction: "out" })];
    const tx = (description: string, amount: number) => firstMatch(rules, { accountId: "a", description, amount })?.id ?? null;
    expect(tx("QR GrabFood 12", -50)).toBe("food");
    expect(tx("GRAB", -5000)).toBe("big");
    expect(tx("GRAB", -50)).toBe("ride");
    expect(tx("GRAB", 50)).toBeNull();
  });
  it("usulan pola selalu cocok dengan deskripsinya", () => {
    for (const d of ["TRSF E-BANKING DB 0201/FTFVA/WS95031 GOFOOD JAKARTA", "QRIS 1234 KOPI KENANGAN", "BUNGA"]) {
      const p = suggestPattern(d);
      expect(p).not.toBe("");
      expect(normalizeDescription(d)).toContain(p);
    }
  });
});
