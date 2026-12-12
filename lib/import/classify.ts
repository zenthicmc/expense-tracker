import { diffDays } from "../dates";
import { normalizeDescription } from "../text";
import type { StatementRow } from "./types";

export type ExistingTx = {
  id: string; date: string; amount: number; normDescription: string; source: "manual" | "import";
};

export type RowMatch =
  | { status: "new" }
  /** Persis sama dengan yang sudah diimpor. */
  | { status: "duplicate"; matchId: string }
  /** Tanggal & nominal sama, deskripsi beda: pengguna yang memutuskan. */
  | { status: "similar"; matchId: string }
  /** Mirip catatan manual: pengguna memilih gabung atau tambah. */
  | { status: "manual"; matchId: string };

export const MATCH_WINDOW_DAYS = 3;

/** Setiap transaksi lama hanya boleh dipasangkan dengan satu baris, sehingga kelebihannya dianggap baru. */
export function classifyRows(rows: StatementRow[], existing: ExistingTx[]): RowMatch[] {
  const result: RowMatch[] = rows.map(() => ({ status: "new" }));
  const free = new Set(existing);
  const imported = existing.filter((e) => e.source === "import");
  const manual = existing.filter((e) => e.source === "manual");

  rows.forEach((row, i) => {
    const norm = normalizeDescription(row.description);
    const match = imported.find((e) => free.has(e) && e.date === row.date && e.amount === row.amount && e.normDescription === norm);
    if (match) { free.delete(match); result[i] = { status: "duplicate", matchId: match.id }; }
  });

  rows.forEach((row, i) => {
    if (result[i].status !== "new") return;
    const match = imported.find((e) => free.has(e) && e.date === row.date && e.amount === row.amount);
    if (match) { free.delete(match); result[i] = { status: "similar", matchId: match.id }; }
  });

  rows.forEach((row, i) => {
    if (result[i].status !== "new") return;
    const match = manual
      .filter((e) => free.has(e) && e.amount === row.amount && Math.abs(diffDays(e.date, row.date)) <= MATCH_WINDOW_DAYS)
      .sort((a, b) => Math.abs(diffDays(a.date, row.date)) - Math.abs(diffDays(b.date, row.date)))[0];
    if (match) { free.delete(match); result[i] = { status: "manual", matchId: match.id }; }
  });

  return result;
}

export type PairCandidate = { id: string; date: string; amount: number };

/**
 * Calon pasangan transfer dari rekening lain untuk tiap baris. `suggested` hanya diisi
 * bila calonnya satu-satunya dan tidak diperebutkan baris lain.
 */
export function findPairs(
  rows: { date: string; amount: number }[],
  others: PairCandidate[],
): { candidates: string[]; suggested: string | null }[] {
  const lists = rows.map((row) =>
    others
      .filter((o) => o.amount === -row.amount && Math.abs(diffDays(o.date, row.date)) <= MATCH_WINDOW_DAYS)
      .sort((a, b) => Math.abs(diffDays(a.date, row.date)) - Math.abs(diffDays(b.date, row.date)))
      .map((o) => o.id));
  const demand = new Map<string, number>();
  for (const list of lists) for (const id of list) demand.set(id, (demand.get(id) ?? 0) + 1);
  return lists.map((candidates) => ({
    candidates,
    suggested: candidates.length === 1 && demand.get(candidates[0]) === 1 ? candidates[0] : null,
  }));
}
