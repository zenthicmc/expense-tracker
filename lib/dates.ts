/** Tanggal transaksi selalu berupa teks "YYYY-MM-DD" tanpa jam. */

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_LONG = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** Hari ini di Asia/Jakarta. Panggil hanya saat ada permintaan, bukan saat prerender. */
export function todayJakarta(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

export function isValidDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
}

export function isValidMonth(text: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(text);
}

export function makeDate(year: number, month: number, day: number): string | null {
  const text = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isValidDate(text) ? text : null;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** b - a dalam hari. */
export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function addMonths(month: string, count: number): string {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function monthRange(month: string): { from: string; to: string } {
  return { from: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) };
}

/**
 * Rentang sebuah "bulan" bila bulan dimulai di tanggal `startDay` (1-28), misalnya tanggal gajian.
 * Namanya mengikuti bulan yang memuat sebagian besar harinya: mulai tanggal 25, "Desember" = 25 Nov-24 Des.
 */
export function periodRange(month: string, startDay: number): { from: string; to: string } {
  if (startDay === 1) return monthRange(month);
  const day = String(startDay).padStart(2, "0");
  const first = startDay > 15 ? addMonths(month, -1) : month;
  return { from: `${first}-${day}`, to: addDays(`${addMonths(first, 1)}-${day}`, -1) };
}

/** Bulan yang memuat tanggal ini. Kebalikan dari periodRange(). */
export function periodOf(date: string, startDay: number): string {
  const month = addDays(date, 1 - startDay).slice(0, 7);
  return startDay > 15 ? addMonths(month, 1) : month;
}

/** "2026-12-11" -> "11 Des 2026" */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

/** "2026-12" -> "Desember 2026" */
export function formatMonth(month: string, style: "long" | "short" = "long"): string {
  const [y, m] = month.split("-").map(Number);
  return `${(style === "long" ? MONTHS_LONG : MONTHS_SHORT)[m - 1]} ${y}`;
}

export function monthShortName(month: string): string {
  return MONTHS_SHORT[Number(month.slice(5, 7)) - 1];
}

/** "JANUARI", "jan", "Agt", "AUG" -> 1..12 */
export function parseMonthName(name: string): number | null {
  const key = name.trim().toLowerCase().slice(0, 3);
  const map: Record<string, number> = {
    jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7,
    agu: 8, agt: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12,
  };
  return map[key] ?? null;
}
