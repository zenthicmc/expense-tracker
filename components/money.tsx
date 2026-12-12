import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatRp } from "@/lib/money";

/** Semua nominal dibungkus kelas "money" supaya bisa disamarkan oleh tombol sembunyikan nominal. */
export function Money({ sen, plus, className }: { sen: number; plus?: boolean; className?: string }) {
  return <span className={cn("money tabular-nums", className)}>{formatRp(sen, { plus })}</span>;
}

/** Untuk teks yang memuat nominal atau berat emas tetapi bukan Rupiah murni. */
export function Private({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("money", className)}>{children}</span>;
}
