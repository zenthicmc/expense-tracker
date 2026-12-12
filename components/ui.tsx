import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const BUTTON = {
  primary: "bg-accent text-accent-foreground hover:opacity-90",
  secondary: "border bg-card hover:bg-hover",
  ghost: "text-muted hover:bg-hover hover:text-foreground",
  danger: "border border-negative/40 text-negative hover:bg-negative/10",
};

export function buttonClass(variant: keyof typeof BUTTON = "secondary", className?: string) {
  return cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3.5 font-medium whitespace-nowrap transition-colors select-none disabled:opacity-50 md:min-h-9 [&_svg]:size-4 [&_svg]:shrink-0",
    BUTTON[variant], className,
  );
}

export function Button({ variant, className, type = "button", ...props }: ComponentProps<"button"> & { variant?: keyof typeof BUTTON }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

const control =
  "min-h-11 w-full rounded-lg border bg-card px-3 text-base text-foreground placeholder:text-muted disabled:opacity-60 md:min-h-9 md:text-sm";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(control, "truncate pr-8", className)} {...props} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="block font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Check({ label, className, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cn("flex min-h-11 items-center gap-2.5 md:min-h-9", className)}>
      <input type="checkbox" className="size-4 shrink-0 accent-accent" {...props} />
      <span>{label}</span>
    </label>
  );
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-xl border bg-card", className)} {...props} />;
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 md:px-5">
      <h2 className="font-semibold">{children}</h2>
      {action}
    </div>
  );
}

const TONE = {
  neutral: "bg-hover text-muted",
  accent: "bg-accent/10 text-accent",
  positive: "bg-positive/10 text-positive",
  warning: "bg-warning/10 text-warning",
  negative: "bg-negative/10 text-negative",
};

export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof TONE; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium [&_svg]:size-3.5", TONE[tone], className)}>
      <span className="truncate">{children}</span>
    </span>
  );
}

export function Notice({ tone = "neutral", children, className }: { tone?: keyof typeof TONE; children: ReactNode; className?: string }) {
  return (
    <div role={tone === "negative" ? "alert" : undefined} className={cn("rounded-lg border px-3.5 py-2.5",
      tone === "negative" && "border-negative/40 bg-negative/5", tone === "warning" && "border-warning/40 bg-warning/5",
      tone === "positive" && "border-positive/40 bg-positive/5", className)}>
      {children}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="text-base font-semibold">{title}</p>
      {children && <p className="max-w-sm text-muted">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-hover", className)} />;
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Memuat" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
