import { formatDate } from "../dates";
import { detectNumberFormat, parseAmount, parseDate } from "./table";
import { ImportError, type Statement, type StatementRow } from "./types";

/** Letak kolom di e-statement Excel Bank Mandiri (Livin'). */
type Columns = { header: number; date: number; description: number; credit: number; debit: number; balance: number };

const text = (row: string[] | undefined, i: number) => (row?.[i] ?? "").trim();

function findColumns(table: string[][]): Columns | null {
  for (const [header, row] of table.entries()) {
    const find = (re: RegExp) => row.findIndex((c) => re.test(c.trim()));
    const cols = {
      header, date: find(/^tanggal$/i), description: find(/^keterangan$/i),
      credit: find(/^dana masuk \(/i), debit: find(/^dana keluar \(/i), balance: find(/^saldo \(/i),
    };
    if (Object.values(cols).every((i) => i >= 0)) return cols;
  }
  return null;
}

export const isMandiriStatement = (table: string[][]) => findColumns(table) !== null;

/** Nilai di sebelah kanan sebuah label, misalnya "Saldo Awal/Initial Balance". */
function valuesBeside(table: string[][], label: RegExp): string[] {
  return table.flatMap((row) => {
    const i = row.findIndex((c) => label.test(c.trim()));
    const value = i < 0 ? undefined : row.slice(i + 1).map((c) => c.trim()).find((c) => c && c !== ":");
    return value ? [value] : [];
  });
}

export function parseMandiri(table: string[][]): Statement {
  const cols = findColumns(table);
  if (!cols) throw new ImportError("Tabel transaksi Mandiri tidak ditemukan di berkas ini.");

  const accountNumbers = new Set(valuesBeside(table, /^nomor rekening/i).map((v) => v.replace(/\D/g, "")).filter(Boolean));
  if (accountNumbers.size > 1) throw new ImportError("Berkas ini memuat lebih dari satu rekening. Unduh e-statement satu per satu.");
  const accountNumber = [...accountNumbers][0] ?? "";

  const summaryText = {
    opening: valuesBeside(table, /^saldo awal/i)[0], closing: valuesBeside(table, /^saldo akhir/i)[0],
    credit: valuesBeside(table, /^dana masuk\s*\//i)[0], debit: valuesBeside(table, /^dana keluar\s*\//i)[0],
  };
  const body = table.slice(cols.header + 1);
  const format = detectNumberFormat([
    ...Object.values(summaryText).filter((v) => v !== undefined),
    ...body.flatMap((r) => [cols.credit, cols.debit, cols.balance].map((c) => text(r, c))).filter((v) => /\d/.test(v)),
  ]);
  const amount = (v: string | undefined) => (v ? (parseAmount(v, format)?.value ?? null) : null);

  const rows: StatementRow[] = [];
  const warnings: string[] = [];
  let opening = amount(summaryText.opening);
  let running: number | null = opening;
  let lastBalance: number | null = null;
  let brokenAt: string | null = null;

  for (const row of body) {
    // Baris jam, judul bahasa Inggris, dan catatan kaki tidak punya tanggal.
    const date = parseDate(text(row, cols.date), "dmy", null);
    if (!date) {
      if (/^\d+(\.00)?$/.test(text(row, 0)) && text(row, cols.description)) warnings.push(`Transaksi nomor ${parseInt(text(row, 0), 10)} tidak terbaca.`);
      continue;
    }
    const description = text(row, cols.description).replace(/\s+/g, " ");
    const value = Math.abs(amount(text(row, cols.credit)) ?? 0) - Math.abs(amount(text(row, cols.debit)) ?? 0);
    if (value === 0) {
      warnings.push(`Baris ${formatDate(date)} "${description.slice(0, 40)}" tidak terbaca.`);
      continue;
    }
    const balance = amount(text(row, cols.balance));
    // Tanpa ringkasan di kepala berkas, saldo awal dihitung dari baris pertama.
    if (rows.length === 0 && opening === null && balance !== null) opening = running = balance - value;
    if (running !== null) running += value;
    if (balance !== null) {
      if (running !== null && running !== balance) brokenAt ??= date;
      running = lastBalance = balance;
    }
    rows.push({ date, description, amount: value });
  }
  if (rows.length === 0) throw new ImportError("Tidak ada transaksi di e-statement ini.");
  if (brokenAt) warnings.push(`Saldo mulai tidak cocok pada ${formatDate(brokenAt)}.`);

  const totalIn = rows.reduce((s, r) => s + Math.max(r.amount, 0), 0);
  const totalOut = rows.reduce((s, r) => s + Math.max(-r.amount, 0), 0);
  const [statedIn, statedOut] = [amount(summaryText.credit), amount(summaryText.debit)];
  if (statedIn !== null && Math.abs(statedIn) !== totalIn) warnings.push("Total uang masuk berbeda dengan ringkasan e-statement.");
  if (statedOut !== null && Math.abs(statedOut) !== totalOut) warnings.push("Total uang keluar berbeda dengan ringkasan e-statement.");

  const day = String.raw`\d{1,2} [A-Za-z]{3,} \d{4}`;
  const period = new RegExp(`^(${day})\\s*[-–]\\s*(${day})$`).exec(valuesBeside(table, /^periode/i)[0] ?? "");
  const dates = rows.map((r) => r.date).sort();
  return {
    source: "mandiri-excel",
    rows, opening,
    closing: amount(summaryText.closing) ?? lastBalance,
    periodStart: (period && parseDate(period[1], "dmy", null)) ?? dates[0],
    periodEnd: (period && parseDate(period[2], "dmy", null)) ?? dates[dates.length - 1],
    warnings,
    accountLast4: accountNumber.length >= 4 ? accountNumber.slice(-4) : null,
  };
}
