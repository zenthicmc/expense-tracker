"use client";
import { useState, useTransition } from "react";
import { classifyTransactions, deleteTransactions } from "@/app/actions/transactions";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { openTxDialog } from "@/lib/events";
import type { TxRow } from "@/lib/services/transactions";
import type { CategoryOption } from "@/lib/types";
import { Amount } from "../amount";
import { ResultSelect } from "../result-select";
import { Badge, Button, Notice } from "../ui";

function KindBadge({ tx }: { tx: TxRow }) {
  if (tx.kind === "adjustment") return <Badge>Penyesuaian saldo</Badge>;
  if (tx.gold) return <Badge tone="accent">{tx.amount < 0 ? "Beli emas" : "Jual emas"}</Badge>;
  if (tx.kind === "transfer") {
    return tx.pairAccountName
      ? <Badge>{tx.amount < 0 ? `Transfer → ${tx.pairAccountName}` : `Transfer ← ${tx.pairAccountName}`}</Badge>
      : <Badge tone="warning">Transfer tanpa pasangan</Badge>;
  }
  if (tx.splits.length) return <Badge tone="accent">Dipecah: {tx.splits.map((s) => s.categoryName).join(", ")}</Badge>;
  if (!tx.categoryName) return <Badge tone="warning">Belum dikategorikan</Badge>;
  return <Badge>{tx.categoryName}</Badge>;
}

/** Daftar transaksi per tanggal. `categories` mengaktifkan pilihan massal. */
export function TxList({ rows, categories }: { rows: TxRow[]; categories?: CategoryOption[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();

  const visible = rows.filter((r) => selected.has(r.id)).map((r) => r.id);
  const toggle = (id: string) => setSelected((old) => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const clear = () => { setSelected(new Set()); setConfirming(false); setError(null); };
  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => start(async () => {
    const r = await fn();
    if (r.ok) clear();
    else setError(r.error);
  });

  const groups: { date: string; rows: TxRow[] }[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last?.date === row.date) last.rows.push(row);
    else groups.push({ date: row.date, rows: [row] });
  }

  return (
    <div>
      {groups.map((g) => (
        <div key={g.date}>
          <h3 className="border-y bg-background px-4 py-1.5 text-xs font-medium text-muted first:border-t-0 md:px-5">{formatDate(g.date)}</h3>
          <ul className="divide-y">
            {g.rows.map((tx) => (
              <li key={tx.id} className={cn("flex items-center hover:bg-hover", selected.has(tx.id) && "bg-accent/5")}>
                {categories && (
                  <label className="grid size-11 shrink-0 place-items-center md:ml-2">
                    <input type="checkbox" className="size-4 accent-accent" checked={selected.has(tx.id)} onChange={() => toggle(tx.id)}
                      aria-label={`Pilih ${tx.description || "transaksi"}`} />
                  </label>
                )}
                <button type="button" onClick={() => openTxDialog(tx)}
                  className={cn("grid min-h-14 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2.5 pr-4 text-left md:pr-5",
                    categories ? "pl-1 md:grid-cols-[minmax(0,1fr)_12rem_8rem_9rem]" : "pl-4 md:pl-5")}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{tx.description || tx.note || (tx.kind === "transfer" ? "Transfer" : "Tanpa deskripsi")}</span>
                    {tx.note && tx.description && <span className="block truncate text-xs text-muted">{tx.note}</span>}
                  </span>
                  <span className={cn("text-right", categories && "md:order-last")}><Amount sen={tx.amount} kind={tx.kind} className="font-medium" /></span>
                  <span className={cn("col-span-2 flex min-w-0 items-center gap-2", categories && "md:contents")}>
                    <span className="min-w-0"><KindBadge tx={tx} /></span>
                    <span className="truncate text-xs text-muted">{tx.accountName}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {categories && visible.length > 0 && (
        <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 space-y-2 rounded-b-xl border-t bg-card p-3 shadow-[0_-4px_16px_rgb(0_0_0/0.08)] md:bottom-0">
          {error && <Notice tone="negative">{error}</Notice>}
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto font-medium">{visible.length} dipilih</span>
            <ResultSelect aria-label="Ubah kategori yang dipilih" className="w-full sm:w-64" categories={categories} value={null} placeholder="Ubah kategori…" disabled={pending}
              onResult={(v) => act(() => classifyTransactions(visible, v))} />
            {confirming
              ? <Button variant="danger" disabled={pending} onClick={() => act(() => deleteTransactions(visible))}>Yakin hapus {visible.length}?</Button>
              : <Button variant="ghost" className="text-negative" onClick={() => setConfirming(true)}>Hapus</Button>}
            <Button variant="ghost" onClick={clear}>Batal</Button>
          </div>
        </div>
      )}
    </div>
  );
}
