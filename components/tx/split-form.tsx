"use client";
import { Plus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { saveSplits } from "@/app/actions/transactions";
import type { TxRow } from "@/lib/services/transactions";
import type { CategoryOption } from "@/lib/types";
import { Amount } from "../amount";
import { Money } from "../money";
import { MoneyInput } from "../money-input";
import { CategorySelect } from "../result-select";
import { Button, Notice } from "../ui";

type Part = { key: number; categoryId: string; amount: number; version: number };

export function SplitForm({ tx, categories, onDone, onCancel }: { tx: TxRow; categories: CategoryOption[]; onDone: () => void; onCancel: () => void }) {
  const kind = tx.kind === "income" ? "income" : "expense";
  const total = Math.abs(tx.amount);
  const [parts, setParts] = useState<Part[]>(() =>
    tx.splits.length
      ? tx.splits.map((s, key) => ({ key, categoryId: s.categoryId, amount: Math.abs(s.amount), version: 0 }))
      : [{ key: 0, categoryId: tx.categoryId ?? "", amount: total, version: 0 }, { key: 1, categoryId: "", amount: 0, version: 0 }]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const rest = total - parts.reduce((s, p) => s + p.amount, 0);
  const set = (key: number, patch: Partial<Part>) => setParts((old) => old.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const ready = rest === 0 && parts.length >= 2 && parts.every((p) => p.categoryId && p.amount > 0);
  // Kategori yang sudah diarsipkan tetap tampil bila masih dipakai pecahan ini.
  const options = [...categories];
  for (const s of tx.splits) if (!options.some((c) => c.id === s.categoryId)) options.push({ id: s.categoryId, name: s.categoryName, parentId: null, kind });

  const save = (list: Part[]) => start(async () => {
    const r = await saveSplits(tx.id, list.map(({ categoryId, amount }) => ({ categoryId, amount })));
    if (r.ok) onDone();
    else setError(r.error);
  });

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) save(parts); }}>
      <p className="text-muted">{tx.description || "Transaksi"}: <Amount sen={tx.amount} className="font-medium text-foreground" /></p>
      <ul className="space-y-3">
        {parts.map((p, i) => (
          <li key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
            <CategorySelect aria-label={`Kategori ${i + 1}`} categories={options} kind={kind} value={p.categoryId} onChange={(e) => set(p.key, { categoryId: e.target.value })} className="max-sm:col-span-2" />
            <MoneyInput key={p.version} aria-label={`Nominal ${i + 1}`} initial={p.amount} onSen={(sen) => set(p.key, { amount: sen ?? 0 })} />
            <button type="button" aria-label={`Hapus bagian ${i + 1}`} disabled={parts.length <= 2} onClick={() => setParts(parts.filter((x) => x.key !== p.key))}
              className="grid size-11 place-items-center rounded-lg text-muted hover:bg-hover hover:text-foreground disabled:opacity-30 md:size-9"><X className="size-4" /></button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => setParts([...parts, { key: Math.max(...parts.map((p) => p.key)) + 1, categoryId: "", amount: Math.max(rest, 0), version: 0 }])}><Plus />Tambah bagian</Button>
        {rest !== 0 && (
          <span className="flex items-center gap-2 text-warning">
            <span>{rest > 0 ? "Sisa" : "Kelebihan"} <Money sen={Math.abs(rest)} /></span>
            {rest > 0 && <Button onClick={() => { const last = parts[parts.length - 1]; set(last.key, { amount: last.amount + rest, version: last.version + 1 }); }}>Isi ke bagian terakhir</Button>}
          </span>
        )}
      </div>
      {error && <Notice tone="negative">{error}</Notice>}
      <div className="flex items-center justify-between gap-2">
        {tx.splits.length > 0 ? <Button variant="ghost" className="text-negative" disabled={pending} onClick={() => save([])}>Satukan lagi</Button> : <span />}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onCancel}>Batal</Button>
          <Button variant="primary" type="submit" disabled={pending || !ready}>{pending ? "Menyimpan…" : "Simpan pecahan"}</Button>
        </div>
      </div>
    </form>
  );
}
