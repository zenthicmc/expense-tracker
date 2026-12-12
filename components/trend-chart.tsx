"use client";
import Link from "next/link";
import { useState } from "react";
import { formatMonth, monthShortName } from "@/lib/dates";
import { formatCompact, formatRp } from "@/lib/money";
import { txUrl } from "@/lib/params";
import type { MonthFlow } from "@/lib/services/reports";
import { cn } from "@/lib/cn";
import { Money } from "./money";

/** Batas atas sumbu yang bulat: 1, 2, 2.5, atau 5 x 10^n. */
function niceMax(value: number): number {
  if (value <= 0) return 100;
  const base = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((m) => m * base).find((m) => m >= value)!;
}

export function TrendChart({ data, selected }: { data: MonthFlow[]; selected: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.flatMap((d) => [d.income, d.expense])));
  const height = (v: number) => `${Math.max(0, (v / max) * 100)}%`;
  const shown = hover === null ? null : data[hover];

  return (
    <div className="px-4 pb-4 md:px-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-chart-in" />Pemasukan</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-chart-out" />Pengeluaran</span>
      </div>
      <div className="relative grid grid-cols-[3rem_1fr] gap-2">
        <div className="relative h-48 text-right text-xs text-muted tabular-nums">
          {[1, 0.5, 0].map((f) => <span key={f} className="money absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${f * 100}%` }}>{formatCompact(max * f)}</span>)}
        </div>
        <div className="relative">
          {[1, 0.5, 0].map((f) => <div key={f} className="absolute inset-x-0 border-t" style={{ bottom: `calc(${f} * 12rem + 1.5rem)` }} />)}
          <div className="relative flex" onMouseLeave={() => setHover(null)}>
            {data.map((d, i) => (
              <Link key={d.month} href={txUrl({ bulan: d.month })} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                aria-label={`${formatMonth(d.month)}: pemasukan ${formatRp(d.income)}, pengeluaran ${formatRp(d.expense)}`}
                className={cn("flex min-w-0 flex-1 flex-col rounded-md", hover === i && "bg-hover")}>
                <span className="flex h-48 items-end justify-center gap-0.5 px-0.5">
                  <span className="w-full max-w-3 rounded-t bg-chart-in" style={{ height: height(d.income) }} />
                  <span className="w-full max-w-3 rounded-t bg-chart-out" style={{ height: height(d.expense) }} />
                </span>
                <span className={cn("h-6 pt-1.5 text-center text-[0.6875rem]", d.month === selected ? "font-semibold text-foreground" : "text-muted", i % 2 === 0 && "max-sm:invisible")}>
                  {monthShortName(d.month)}
                </span>
              </Link>
            ))}
          </div>
          {shown && hover !== null && (
            <div role="status" className={cn("pointer-events-none absolute top-0 z-10 rounded-lg border bg-card px-3 py-2 text-xs shadow-lg",
              hover < data.length / 2 ? "right-0" : "left-0")}>
              <p className="mb-1 font-semibold">{formatMonth(shown.month)}</p>
              <p className="flex justify-between gap-4"><span className="flex items-center gap-1.5 text-muted"><span className="h-0.5 w-3 bg-chart-in" />Pemasukan</span><Money sen={shown.income} /></p>
              <p className="flex justify-between gap-4"><span className="flex items-center gap-1.5 text-muted"><span className="h-0.5 w-3 bg-chart-out" />Pengeluaran</span><Money sen={shown.expense} /></p>
              <p className="mt-1 flex justify-between gap-4 border-t pt-1"><span className="text-muted">Selisih</span><Money sen={shown.income - shown.expense} className="font-medium" /></p>
            </div>
          )}
        </div>
      </div>
      <details className="mt-1 text-xs">
        <summary className="inline-flex min-h-11 items-center text-muted underline-offset-2 hover:underline">Lihat sebagai tabel</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead className="text-left text-muted"><tr><th className="py-1 font-medium">Bulan</th><th className="text-right font-medium">Pemasukan</th><th className="text-right font-medium">Pengeluaran</th></tr></thead>
          <tbody className="divide-y">{data.map((d) => <tr key={d.month}><td className="py-1">{formatMonth(d.month, "short")}</td><td className="text-right"><Money sen={d.income} /></td><td className="text-right"><Money sen={d.expense} /></td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
