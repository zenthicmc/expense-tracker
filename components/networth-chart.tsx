"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatDate, monthShortName } from "@/lib/dates";
import { formatCompact } from "@/lib/money";
import type { WorthPoint } from "@/lib/services/networth";
import { Money } from "./money";

function niceStep(range: number): number {
  const base = 10 ** Math.floor(Math.log10(range));
  return [0.5, 1, 2, 2.5, 5, 10].map((m) => m * base).find((s) => range / s <= 4)!;
}

export function NetWorthChart({ points }: { points: WorthPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const values = points.map((p) => p.total);
  const step = niceStep(Math.max(Math.max(0, ...values) - Math.min(0, ...values), 100));
  const top = Math.max(Math.ceil(Math.max(0, ...values) / step) * step, step);
  const bottom = Math.floor(Math.min(0, ...values) / step) * step;
  const ticks = Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => bottom + i * step);
  const x = (i: number) => (i / (points.length - 1)) * 100;
  const y = (v: number) => ((top - v) / (top - bottom)) * 100;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.total)}`).join("");
  const area = `${line}L100,${y(0)}L0,${y(0)}Z`;
  const dot = (i: number) => (
    <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-in ring-2 ring-card" style={{ left: `${x(i)}%`, top: `${y(points[i].total)}%` }} />
  );
  const shown = hover === null ? null : points[hover];

  return (
    <div>
      <div className="grid grid-cols-[3.25rem_1fr] gap-2">
        <div className="relative h-40 text-right text-xs text-muted tabular-nums">
          {ticks.map((t) => <span key={t} className="money absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(t)}%` }}>{formatCompact(t)}</span>)}
        </div>
        <div className="relative h-40" onMouseLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - box.left) / box.width) * (points.length - 1));
            setHover(Math.min(points.length - 1, Math.max(0, i)));
          }}>
          {ticks.map((t) => <div key={t} className="absolute inset-x-0 border-t" style={{ top: `${y(t)}%` }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            <path d={area} className="fill-chart-in/10" />
            <path d={line} fill="none" className="stroke-chart-in" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {hover !== null && <div className="absolute inset-y-0 w-px bg-muted" style={{ left: `${x(hover)}%` }} />}
          {dot(hover ?? points.length - 1)}
          {shown && hover !== null && (
            <div role="status" className={cn("pointer-events-none absolute -top-2 z-10 space-y-0.5 rounded-lg border bg-card px-3 py-2 text-xs shadow-lg", hover < points.length / 2 ? "right-0" : "left-0")}>
              <p className="font-semibold">{formatDate(shown.date)}</p>
              {([["Kas", shown.cash], ["Emas", shown.gold], ["Utang", -shown.debt]] as const).map(([label, sen]) => (
                <p key={label} className="flex justify-between gap-4"><span className="text-muted">{label}</span><Money sen={sen} /></p>
              ))}
              <p className="flex justify-between gap-4 border-t pt-0.5"><span className="text-muted">Bersih</span><Money sen={shown.total} className="font-medium" /></p>
            </div>
          )}
        </div>
        <span />
        <div className="relative h-5 text-[0.6875rem] text-muted">
          {points.map((p, i) => (
            <span key={p.month} style={{ left: `${x(i)}%` }}
              className={cn("absolute whitespace-nowrap", i === 0 ? "" : i === points.length - 1 ? "-translate-x-full" : "-translate-x-1/2", i % 2 === 1 && i !== points.length - 1 && "max-sm:hidden", i === points.length - 2 && "max-sm:hidden")}>
              {monthShortName(p.month)}
            </span>
          ))}
        </div>
      </div>
      <details className="text-xs">
        <summary className="inline-flex min-h-11 items-center text-muted underline-offset-2 hover:underline">Lihat sebagai tabel</summary>
        <div className="overflow-x-auto">
          <table className="mt-1 w-full whitespace-nowrap tabular-nums">
            <thead className="text-muted"><tr><th className="py-1 text-left font-medium">Per tanggal</th>{["Kas", "Emas", "Utang", "Bersih"].map((h) => <th key={h} className="pl-3 text-right font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">{points.map((p) => (
              <tr key={p.month}><td className="py-1">{formatDate(p.date)}</td>{[p.cash, p.gold, -p.debt, p.total].map((v, i) => <td key={i} className="pl-3 text-right"><Money sen={v} /></td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export function WorthDelta({ now, before, label }: { now: number; before: number; label: string }) {
  const diff = now - before;
  return <span className={cn(diff > 0 && "text-positive", diff < 0 && "text-negative")}>{diff >= 0 ? "Naik" : "Turun"} <Money sen={Math.abs(diff)} /> sejak {label}</span>;
}
