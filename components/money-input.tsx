"use client";
import { useState, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { formatNumber, parseRpInput } from "@/lib/money";
import { Input } from "./ui";

function formatTyping(text: string): string {
  const [whole, ...rest] = text.replace(/[^\d,]/g, "").split(",");
  const grouped = whole.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+$)/g, ".");
  return rest.length ? `${grouped || "0"},${rest.join("").slice(0, 2)}` : grouped;
}

/** Kotak nominal dengan titik ribuan otomatis. Baca nilainya dengan parseRpInput(). */
export function MoneyInput({ initial, onSen, className, ...props }: Omit<ComponentProps<"input">, "value" | "onChange" | "type"> & { initial?: number | null; onSen?: (sen: number | null) => void }) {
  const [text, setText] = useState(initial ? formatNumber(initial, { exact: true }) : "");
  return (
    <div className="relative">
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">Rp</span>
      <Input inputMode="decimal" autoComplete="off" value={text} onChange={(e) => { const next = formatTyping(e.target.value); setText(next); onSen?.(parseRpInput(next)); }}
        className={cn("pl-9 tabular-nums", className)} {...props} />
    </div>
  );
}
