import { isValidDate, makeDate, parseMonthName } from "../dates";
import { toSen } from "../money";
import { ImportError, type Statement, type StatementRow } from "./types";

export type DateFormat = "dmy" | "mdy" | "ymd";

/** Cara membaca CSV/Excel: nomor kolom dihitung dari 0. */
export type Mapping = {
  headerRow: number;
  date: number;
  description: number[];
  /** signed: satu kolom bertanda +/-; marker: nominal + kolom/akhiran DB/CR; split: kolom keluar & masuk terpisah. */
  mode: "signed" | "marker" | "split";
  amount: number | null;
  marker: number | null;
  debit: number | null;
  credit: number | null;
  balance: number | null;
  dateFormat: DateFormat;
  /** Untuk tanggal tanpa tahun, misalnya "05/12". */
  year: number | null;
  /** Balik tanda, misalnya kartu kredit yang menulis belanja sebagai angka plus. */
  invert: boolean;
};

const HEADERS = {
  date: /^(tanggal|tgl|date|waktu|transaction date|posting date|post date)/i,
  description: /(keterangan|deskripsi|description|uraian|remark|detail|catatan|transaksi|merchant|note)/i,
  debit: /^(debit|debet|keluar|pengeluaran|withdrawal|uang keluar|dana keluar|outgoing|mutasi debet|db)/i,
  credit: /^(kredit|credit|masuk|pemasukan|deposit|uang masuk|dana masuk|incoming|mutasi kredit|cr)/i,
  amount: /(jumlah|nominal|amount|mutasi|nilai)/i,
  marker: /^(d\/c|d\/k|db\/cr|dk|dc|tipe|type|jenis|cr\/db)/i,
  balance: /(saldo|balance)/i,
};

const cell = (row: string[] | undefined, index: number | null) =>
  index === null || !row ? "" : (row[index] ?? "").trim();

export function guessMapping(table: string[][], invert = false): Mapping {
  let headerRow = 0;
  let best = -1;
  table.slice(0, 30).forEach((row, i) => {
    const score = Object.values(HEADERS).filter((re) => row.some((c) => re.test(c.trim()))).length;
    const hasDate = row.some((c) => HEADERS.date.test(c.trim()));
    if (hasDate && score > best) { best = score; headerRow = i; }
  });

  const header = (table[headerRow] ?? []).map((c) => c.trim());
  const used = new Set<number>();
  const take = (re: RegExp) => {
    const i = header.findIndex((c, idx) => !used.has(idx) && re.test(c));
    if (i >= 0) used.add(i);
    return i >= 0 ? i : null;
  };
  const date = take(HEADERS.date) ?? 0;
  const balance = take(HEADERS.balance);
  const debit = take(HEADERS.debit);
  const credit = take(HEADERS.credit);
  const marker = take(HEADERS.marker);
  const amount = take(HEADERS.amount);
  const description = take(HEADERS.description);

  const body = table.slice(headerRow + 1);
  const hasSuffix = amount !== null && body.some((r) => /\b(DB|CR|D|K)\s*$/i.test(cell(r, amount)));
  const mode = debit !== null && credit !== null ? "split" : marker !== null || hasSuffix ? "marker" : "signed";
  return {
    headerRow, date,
    description: description !== null ? [description] : [],
    mode, amount, marker, debit, credit, balance,
    dateFormat: guessDateFormat(body.map((r) => cell(r, date))),
    year: null,
    invert: mode === "signed" && invert,
  };
}

export function guessDateFormat(values: string[]): DateFormat {
  const parts = values.map((v) => /^'?(\d{1,4})[/\-.](\d{1,2})/.exec(v)).filter((m) => m !== null);
  if (parts.some((m) => m[1].length === 4)) return "ymd";
  if (parts.some((m) => Number(m[1]) > 12)) return "dmy";
  if (parts.some((m) => Number(m[2]) > 12)) return "mdy";
  return "dmy";
}

export function parseDate(raw: string, format: DateFormat, year: number | null): string | null {
  const text = raw.trim().replace(/^'/, "");
  const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(text);
  if (iso) return makeDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const named = /^(\d{1,2})[\s-]+([A-Za-z]{3,})\.?[\s-]*(\d{4}|\d{2})?\b/.exec(text);
  if (named) {
    const month = parseMonthName(named[2]);
    const y = named[3] ? fullYear(named[3]) : year;
    return month && y ? makeDate(y, month, Number(named[1])) : null;
  }

  const numeric = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}|\d{2}))?(?!\d)/.exec(text);
  if (!numeric) return null;
  const y = numeric[3] ? fullYear(numeric[3]) : year;
  if (!y) return null;
  const [a, b] = [Number(numeric[1]), Number(numeric[2])];
  return format === "mdy" ? makeDate(y, a, b) : makeDate(y, b, a);
}

export type NumberFormat = "dot" | "comma"; // pemisah ribuan

/** Menentukan pemisah ribuan dari seluruh isi kolom, karena "1.234" saja bersifat ambigu. */
export function detectNumberFormat(values: string[]): NumberFormat {
  for (const v of values) {
    const s = v.replace(/[^\d.,]/g, "");
    const dot = s.lastIndexOf(".");
    const comma = s.lastIndexOf(",");
    if (dot >= 0 && comma >= 0) return dot > comma ? "comma" : "dot";
    if ((s.match(/\./g) ?? []).length > 1) return "dot";
    if ((s.match(/,/g) ?? []).length > 1) return "comma";
    if (dot >= 0 && s.length - dot - 1 !== 3) return "comma";
    if (comma >= 0 && s.length - comma - 1 !== 3) return "dot";
  }
  // Tersisa angka seperti "1.234" atau "1,234": pemisah yang ada pasti ribuan.
  return values.some((v) => v.includes(",")) ? "comma" : "dot";
}

export function parseAmount(raw: string, format: NumberFormat): { value: number; marker: "in" | "out" | null } | null {
  let text = raw.trim().toUpperCase().replace(/RP\.?|IDR/g, "").replace("−", "-").trim();
  if (!text || text === "-") return null;
  let marker: "in" | "out" | null = null;
  const suffix = /\s*(DB|DR|D|CR|K)\.?$/.exec(text);
  if (suffix) {
    marker = suffix[1] === "CR" || suffix[1] === "K" ? "in" : "out";
    text = text.slice(0, suffix.index).trim();
  }
  const negative = /^\(.*\)$/.test(text) || /^-|-$/.test(text);
  text = text.replace(/[()\s+-]/g, "");
  text = format === "dot" ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  try {
    const value = toSen(text);
    return { value: negative ? -value : value, marker };
  } catch {
    return null;
  }
}

export function parseTable(table: string[][], mapping: Mapping): Statement {
  const body = table.slice(mapping.headerRow + 1).filter((r) => r.some((c) => c.trim()));
  const amountColumns = mapping.mode === "split" ? [mapping.debit, mapping.credit] : [mapping.amount];
  if (amountColumns.some((c) => c === null)) throw new ImportError("Pilih kolom nominal terlebih dahulu.");
  if (mapping.description.length === 0) throw new ImportError("Pilih kolom keterangan terlebih dahulu.");

  const numbers = body.flatMap((r) => [...amountColumns, mapping.balance].map((c) => cell(r, c))).filter(Boolean);
  const format = detectNumberFormat(numbers);
  const parsed: (StatementRow & { balance: number | null })[] = [];
  let skipped = 0;
  let noYear = false;

  for (const row of body) {
    const rawDate = cell(row, mapping.date);
    const date = parseDate(rawDate, mapping.dateFormat, mapping.year);
    if (!date && /^'?\d{1,2}[/-]\d{1,2}$/.test(rawDate)) noYear = true;

    let amount: number | null = null;
    if (mapping.mode === "split") {
      const out = parseAmount(cell(row, mapping.debit), format)?.value ?? 0;
      const into = parseAmount(cell(row, mapping.credit), format)?.value ?? 0;
      amount = Math.abs(into) - Math.abs(out);
    } else {
      const value = parseAmount(cell(row, mapping.amount), format);
      if (value && mapping.mode === "marker") {
        const text = cell(row, mapping.marker).toUpperCase();
        const direction = value.marker ?? (/^(C|K|IN|MASUK)/.test(text) ? "in" : /^(D|OUT|KELUAR)/.test(text) ? "out" : null);
        // Nominal yang arahnya tidak jelas tidak boleh ditebak.
        if (direction) amount = direction === "in" ? Math.abs(value.value) : -Math.abs(value.value);
      } else if (value) {
        amount = value.value;
      }
    }
    if (!date || !amount) { skipped++; continue; }
    parsed.push({
      date,
      description: mapping.description.map((c) => cell(row, c)).filter(Boolean).join(" ").replace(/\s+/g, " "),
      amount: mapping.invert ? -amount : amount,
      balance: parseAmount(cell(row, mapping.balance), format)?.value ?? null,
    });
  }

  if (parsed.length === 0) {
    throw new ImportError(noYear
      ? "Tanggal di berkas ini tidak memuat tahun. Isi tahunnya terlebih dahulu."
      : "Tidak ada transaksi yang terbaca. Periksa lagi pilihan kolomnya.");
  }

  // Sebagian bank mengurutkan dari yang terbaru.
  if (parsed[0].date > parsed[parsed.length - 1].date || (sameDay(parsed) && continuity(parsed) < continuity([...parsed].reverse()))) {
    parsed.reverse();
  }

  const first = parsed[0];
  const last = parsed[parsed.length - 1];
  const hasBalance = mapping.balance !== null && first.balance !== null && last.balance !== null;
  const dates = parsed.map((r) => r.date).filter(isValidDate).sort();
  return {
    source: "table",
    rows: parsed.map(({ date, description, amount }) => ({ date, description, amount })),
    opening: hasBalance ? first.balance! - first.amount : null,
    closing: hasBalance ? last.balance : null,
    periodStart: dates[0],
    periodEnd: dates[dates.length - 1],
    warnings: skipped ? [`${skipped} baris dilewati karena bukan transaksi atau tidak terbaca.`] : [],
  };
}

const sameDay = (rows: { date: string }[]) => rows[0].date === rows[rows.length - 1].date;

/** Jumlah baris yang saldonya menyambung dari baris sebelumnya. */
function continuity(rows: { amount: number; balance: number | null }[]): number {
  return rows.filter((r, i) => i > 0 && r.balance !== null && rows[i - 1].balance !== null
    && rows[i - 1].balance! + r.amount === r.balance).length;
}
