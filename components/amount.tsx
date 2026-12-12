import { cn } from "@/lib/cn";
import { formatRp } from "@/lib/money";
import type { Kind } from "@/lib/types";

/** Hijau hanya untuk pemasukan; pengeluaran memakai warna teks biasa dengan tanda minus. */
export function Amount({ sen, kind, className }: { sen: number; kind?: Kind; className?: string }) {
  return (
    <span className={cn("money whitespace-nowrap tabular-nums", kind === "income" && "text-positive", kind === "transfer" && "text-muted", className)}>
      {formatRp(sen, { plus: true })}
    </span>
  );
}
