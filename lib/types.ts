export const ACCOUNT_TYPES = ["bank", "ewallet", "cash", "credit_card", "loan"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: "Bank", ewallet: "E-wallet", cash: "Tunai", credit_card: "Kartu kredit", loan: "Pinjaman",
};
export const isDebtType = (type: AccountType) => type === "credit_card" || type === "loan";

export const KINDS = ["income", "expense", "transfer", "adjustment"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = {
  income: "Pemasukan", expense: "Pengeluaran", transfer: "Transfer", adjustment: "Penyesuaian",
};

export type CategoryKind = "income" | "expense";

export type CategoryOption = { id: string; name: string; parentId: string | null; kind: CategoryKind };
export type AccountOption = { id: string; name: string; type: AccountType; last4: string | null };
export type FormOptions = { accounts: AccountOption[]; categories: CategoryOption[]; today: string };

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
