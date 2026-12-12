import { normalizeDescription } from "./text";

export type RuleLike = {
  pattern: string;
  accountId: string | null;
  direction: "in" | "out" | null;
  minAmount: number | null;
  maxAmount: number | null;
  setKind: "income" | "expense" | "transfer";
  categoryId: string | null;
};

export function ruleMatches(rule: RuleLike, tx: { accountId: string; description: string; amount: number }): boolean {
  const size = Math.abs(tx.amount);
  const pattern = normalizeDescription(rule.pattern);
  return (
    pattern !== "" &&
    // Uang keluar tidak mungkin menjadi pemasukan.
    !(rule.setKind === "income" && tx.amount < 0) &&
    normalizeDescription(tx.description).includes(pattern) &&
    (rule.accountId === null || rule.accountId === tx.accountId) &&
    (rule.direction === null || (rule.direction === "in") === tx.amount > 0) &&
    (rule.minAmount === null || size >= rule.minAmount) &&
    (rule.maxAmount === null || size <= rule.maxAmount)
  );
}

/** `rules` harus sudah urut prioritas; yang pertama cocok dipakai. */
export function firstMatch<R extends RuleLike>(rules: R[], tx: { accountId: string; description: string; amount: number }): R | null {
  return rules.find((r) => ruleMatches(r, tx)) ?? null;
}
