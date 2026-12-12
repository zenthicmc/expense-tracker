import { addDays, diffDays } from "../dates";

export type Period = { start: string; end: string; exact: boolean };
export type Gap = { from: string; to: string };

/**
 * Rentang yang belum tercakup di antara dua e-statement. Berkas CSV biasa tidak menyebut periodenya
 * (hanya tanggal transaksi pertama dan terakhir), jadi baru dianggap terlewat bila jaraknya lebih dari sebulan.
 */
export function findGaps(periods: Period[]): Gap[] {
  const sorted = [...periods].sort((a, b) => a.start.localeCompare(b.start));
  const gaps: Gap[] = [];
  let cover = sorted[0];
  for (const p of sorted.slice(1)) {
    const missing = diffDays(cover.end, p.start) - 1;
    if (missing > (cover.exact && p.exact ? 0 : 31)) gaps.push({ from: addDays(cover.end, 1), to: addDays(p.start, -1) });
    if (p.end >= cover.end) cover = p;
  }
  return gaps;
}
