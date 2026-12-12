import { makeDate, monthRange, parseMonthName } from "../dates";
import { formatDate } from "../dates";
import { toSen } from "../money";
import { ImportError, type Statement, type StatementRow } from "./types";

/** Satu potongan teks di halaman PDF: posisi kiri, lebar, dan isinya. */
export type TextItem = { x: number; w: number; text: string };
export type Line = TextItem[];

const AMOUNT = /^(-?[\d,]+\.\d{2})(?:\s*(DB|CR))?$/;

const joined = (line: Line) => line.map((i) => i.text).join(" ").replace(/\s+/g, " ").trim().toUpperCase();
const center = (i: TextItem) => i.x + i.w / 2;
const amountOf = (text: string) => toSen(text.replace(/,/g, ""));

type Columns = { desc: number; amountFrom: number; mutation: number; balance: number };

/** Baris judul tabel menentukan letak kolom di halaman itu. */
function findColumns(line: Line): Columns | null {
  const find = (word: string) => line.find((i) => i.text.replace(/\s/g, "").toUpperCase() === word);
  const date = find("TANGGAL");
  const desc = find("KETERANGAN");
  const mutation = find("MUTASI");
  const balance = find("SALDO");
  if (!date || !desc || !mutation || !balance) return null;
  const branch = find("CBG");
  return {
    desc: desc.x,
    amountFrom: branch ? branch.x - 5 : mutation.x - 60,
    mutation: center(mutation),
    balance: center(balance),
  };
}

export function isBcaStatement(pages: Line[][]): boolean {
  const lines = pages.flat();
  return lines.some((l) => findColumns(l)) && lines.some((l) => /PERIODE\s*:?\s*[A-Z]+\s+\d{4}/.test(joined(l)));
}

/** Membaca e-statement rekening BCA dari teks PDF yang sudah dikelompokkan per baris. */
export function parseBca(pages: Line[][]): Statement {
  const all = pages.flat().map(joined);
  const period = all.map((t) => /PERIODE\s*:?\s*([A-Z]+)\s+(\d{4})/.exec(t)).find(Boolean);
  const month = period ? parseMonthName(period[1]) : null;
  if (!period || !month) throw new ImportError("Periode e-statement tidak ditemukan.");
  const year = Number(period[2]);

  const rows: (StatementRow & { balance: number | null })[] = [];
  const warnings: string[] = [];
  let opening: number | null = null;
  let closing: number | null = null;
  let footerIn: number | null = null;
  let footerOut: number | null = null;
  let foundTable = false;

  for (const page of pages) {
    let columns: Columns | null = null;
    /** Baris lanjutan hanya menempel ke transaksi, bukan ke "SALDO AWAL". */
    let target: (typeof rows)[number] | null = rows.at(-1) ?? null;

    for (const rawLine of page) {
      const header = findColumns(rawLine);
      if (header) {
        columns = header;
        foundTable = true;
        continue;
      }
      if (!columns) continue;
      const cols = columns;
      const text = joined(rawLine);

      const footer = /^(SALDO\s*AWAL|MUTASI\s*CR|MUTASI\s*DB|SALDO\s*AKHIR)\s*:\s*(-?[\d,]+\.\d{2})/.exec(text);
      if (footer) {
        const value = amountOf(footer[2]);
        const key = footer[1].replace(/\s/g, "");
        if (key === "SALDOAWAL") opening = value;
        else if (key === "MUTASICR") footerIn = value;
        else if (key === "MUTASIDB") footerOut = value;
        else closing = value;
        target = null;
        continue;
      }
      if (/^BERSAMBUNG\s+KE/.test(text)) {
        columns = null;
        continue;
      }

      // Tanggal kadang menyatu dengan awal keterangan dalam satu potongan teks.
      let line = rawLine;
      let dayMonth: string | null = null;
      const first = rawLine[0];
      const lead = first && /^(\d{2}\/\d{2})(?:\s+(.*))?$/.exec(first.text.trim());
      if (lead && first.x < cols.desc) {
        dayMonth = lead[1];
        line = [...(lead[2] ? [{ ...first, x: cols.desc, text: lead[2] }] : []), ...rawLine.slice(1)];
      }

      const description = line
        .filter((i) => center(i) < cols.amountFrom || (i.x < cols.amountFrom && !AMOUNT.test(i.text.trim())))
        .map((i) => i.text.trim()).filter(Boolean).join(" ");
      let mutation: number | null = null;
      let balance: number | null = null;
      let debit = false;
      for (const item of line) {
        if (center(item) < cols.amountFrom) continue;
        const value = item.text.trim().toUpperCase();
        if (value === "DB") debit = true;
        const match = AMOUNT.exec(value);
        if (!match) continue;
        if (match[2] === "DB") debit = true;
        if (Math.abs(center(item) - cols.mutation) <= Math.abs(center(item) - cols.balance)) mutation = amountOf(match[1]);
        else balance = amountOf(match[1]);
      }

      if (dayMonth) {
        if (/^SALDO\s*AWAL/.test(description.toUpperCase())) {
          opening ??= balance ?? mutation;
          target = null;
          continue;
        }
        const [day, rowMonth] = dayMonth.split("/").map(Number);
        const date = makeDate(rowMonth > month ? year - 1 : year, rowMonth, day);
        if (!date || mutation === null || mutation === 0) {
          warnings.push(`Baris ${dayMonth} "${description.slice(0, 40)}" tidak terbaca.`);
          target = null;
          continue;
        }
        target = { date, description, amount: debit ? -mutation : mutation, balance };
        rows.push(target);
      } else if (target) {
        if (description) target.description = `${target.description} ${description}`.trim();
        if (balance !== null) target.balance = balance;
      }
    }
  }

  if (!foundTable) throw new ImportError("Tabel mutasi tidak ditemukan di PDF ini.");
  if (rows.length === 0 && opening === null) throw new ImportError("Tidak ada transaksi yang terbaca di PDF ini.");

  closing ??= rows.findLast((r) => r.balance !== null)?.balance ?? null;

  if (opening !== null) {
    let running = opening;
    for (const row of rows) {
      running += row.amount;
      if (row.balance !== null && row.balance !== running) {
        warnings.push(`Saldo mulai tidak cocok pada ${formatDate(row.date)}.`);
        break;
      }
    }
  }
  const totalIn = rows.reduce((s, r) => s + Math.max(r.amount, 0), 0);
  const totalOut = rows.reduce((s, r) => s + Math.max(-r.amount, 0), 0);
  if (footerIn !== null && footerIn !== totalIn) warnings.push("Total uang masuk berbeda dengan ringkasan e-statement.");
  if (footerOut !== null && footerOut !== totalOut) warnings.push("Total uang keluar berbeda dengan ringkasan e-statement.");

  const account = all.map((t) => /NO\.?\s*REKENING\s*:?\s*(\d{6,})/.exec(t)).find(Boolean);
  const range = monthRange(`${year}-${String(month).padStart(2, "0")}`);
  return {
    source: "bca-pdf",
    rows: rows.map(({ date, description, amount }) => ({ date, description, amount })),
    opening, closing, periodStart: range.from, periodEnd: range.to, warnings,
    accountLast4: account ? account[1].slice(-4) : null,
  };
}
