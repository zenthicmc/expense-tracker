import { isValidDate, isValidMonth, periodRange } from "./dates";
import { parseRpInput } from "./money";
import type { TxFilters } from "./services/transactions";
import { KINDS, type Kind } from "./types";

export type SearchParams = Record<string, string | string[] | undefined>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

/** Alamat bisa diketik siapa saja; isian yang tidak valid diabaikan. */
export function parseTxParams(p: SearchParams, startDay: number): { filters: TxFilters; page: number; month: string | null } {
  const rawMonth = one(p.bulan);
  const month = rawMonth && isValidMonth(rawMonth) ? rawMonth : null;
  const range = month ? periodRange(month, startDay) : null;
  const date = (v: string | undefined) => (v && isValidDate(v) ? v : undefined);
  const category = one(p.kategori);
  const account = one(p.rekening);
  const kind = one(p.jenis);
  const sen = (v: string | undefined) => (v ? parseRpInput(v) ?? undefined : undefined);
  return {
    month,
    page: Math.max(1, Math.floor(Number(one(p.hal))) || 1),
    filters: {
      q: one(p.q)?.slice(0, 100),
      from: date(one(p.dari)) ?? range?.from,
      to: date(one(p.sampai)) ?? range?.to,
      accountId: account && isUuid(account) ? account : undefined,
      categoryId: category === "none" || (category && isUuid(category)) ? category : undefined,
      kind: (KINDS as readonly string[]).includes(kind ?? "") ? (kind as Kind) : undefined,
      min: sen(one(p.min)), max: sen(one(p.max)),
      unpaired: one(p.pasangan) === "belum" || undefined,
    },
  };
}

export function txUrl(params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const text = q.toString();
  return text ? `/transaksi?${text}` : "/transaksi";
}
