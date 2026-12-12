import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { addMonths, formatDate, formatMonth, periodRange } from "@/lib/dates";

export function MonthNav({ month, current, path, startDay }: { month: string; current: string; path: string; startDay: number }) {
  const arrow = "grid size-11 place-items-center rounded-lg text-muted hover:bg-hover hover:text-foreground md:size-9";
  const range = periodRange(month, startDay);
  return (
    <nav aria-label="Pilih bulan" className="flex flex-wrap items-center gap-1">
      <Link href={`${path}?bulan=${addMonths(month, -1)}`} aria-label="Bulan sebelumnya" className={arrow}><ChevronLeft className="size-4" /></Link>
      <span className="min-w-32 text-center font-semibold">{formatMonth(month)}</span>
      {month < current
        ? <Link href={`${path}?bulan=${addMonths(month, 1)}`} aria-label="Bulan berikutnya" className={arrow}><ChevronRight className="size-4" /></Link>
        : <span className={`${arrow} opacity-30`}><ChevronRight className="size-4" /></span>}
      {startDay !== 1 && <span className="px-2 text-xs text-muted">{formatDate(range.from)} – {formatDate(range.to)}</span>}
      {month !== current && <Link href={path} className="inline-flex min-h-11 items-center px-2 text-accent hover:underline md:min-h-9">Bulan ini</Link>}
    </nav>
  );
}
