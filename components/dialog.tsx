"use client";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Memakai <dialog> bawaan browser: fokus terkunci di dalam, Esc menutup. Di HP muncul dari bawah. */
export function Dialog({ open, onClose, title, children, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={cn(
        "fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl border bg-card p-0 text-left text-foreground open:flex",
        "md:inset-0 md:m-auto md:h-fit md:max-h-[88dvh] md:rounded-2xl", wide ? "md:max-w-2xl" : "md:max-w-md",
      )}
    >
      {open && (
        <>
          <header className="flex items-center justify-between gap-3 border-b py-2 pr-2 pl-5">
            <h2 className="text-base font-semibold">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-11 place-items-center rounded-lg text-muted hover:bg-hover hover:text-foreground">
              <X className="size-5" />
            </button>
          </header>
          <div className="overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
        </>
      )}
    </dialog>
  );
}
