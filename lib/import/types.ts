export type StatementRow = { date: string; description: string; amount: number };

export type Statement = {
  source: "bca-pdf" | "mandiri-excel" | "table";
  rows: StatementRow[];
  /** null bila berkas tidak memuat saldo. */
  opening: number | null;
  closing: number | null;
  periodStart: string;
  periodEnd: string;
  warnings: string[];
  /** 4 digit terakhir nomor rekening di berkas, untuk memilih rekening otomatis. */
  accountLast4?: string | null;
};

export class ImportError extends Error {
  override name = "ImportError";
}

/** Berkas berkata sandi; `wrong` bila kata sandi yang dicoba salah. */
export class PasswordNeeded extends Error {
  constructor(readonly wrong: boolean) {
    super("password");
  }
}

export type ReconcileStatus = "cocok" | "belum_cocok" | "tidak_bisa_dicek";

/** Saldo awal + mutasi harus sama dengan saldo akhir. */
export function reconcile(s: Pick<Statement, "opening" | "closing"> & { rows: { amount: number }[] }): {
  status: ReconcileStatus;
  difference: number | null;
} {
  if (s.opening === null || s.closing === null) return { status: "tidak_bisa_dicek", difference: null };
  const total = s.rows.reduce((sum, r) => sum + r.amount, s.opening);
  const difference = s.closing - total;
  return { status: difference === 0 ? "cocok" : "belum_cocok", difference };
}
