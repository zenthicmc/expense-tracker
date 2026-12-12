import { cn } from "@/lib/cn";
import { Money } from "../money";

/** Untung hijau, rugi merah; tanda +/- dan persen selalu ikut ditulis. */
export function Profit({ sen, base, className }: { sen: number; base?: number; className?: string }) {
  const percent = base && base > 0 ? `${sen < 0 ? "−" : "+"}${Math.abs((sen / base) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : null;
  return (
    <span className={cn(sen > 0 && "text-positive", sen < 0 && "text-negative", className)}>
      <Money sen={sen} plus />{percent && <span className="ml-1.5 text-xs font-normal tabular-nums">({percent})</span>}
    </span>
  );
}
