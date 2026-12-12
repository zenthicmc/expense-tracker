"use client";
import { Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { archiveCategory, createCategory, mergeCategory, renameCategory } from "@/app/actions/categories";
import type { CategoryRow } from "@/lib/services/categories";
import type { CategoryKind } from "@/lib/types";
import { Dialog } from "../dialog";
import { orderedCategories } from "../result-select";
import { Badge, Button, Field, Input, Notice, Select } from "../ui";

type Editing = { category: CategoryRow | null; kind: CategoryKind; parentId: string | null };

export function CategoryManager({ categories }: { categories: CategoryRow[] }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const visible = categories.filter((c) => showArchived || !c.archived);
  const byId = new Map(categories.map((c) => [c.id, c]));
  return (
    <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
      {(["expense", "income"] as const).map((kind) => (
        <div key={kind}>
          <div className="mb-1 flex items-center justify-between">
            <h3 className="font-medium">{kind === "expense" ? "Pengeluaran" : "Pemasukan"}</h3>
            <Button variant="ghost" onClick={() => setEditing({ category: null, kind, parentId: null })}><Plus />Tambah</Button>
          </div>
          <ul className="divide-y rounded-lg border">
            {orderedCategories(visible, kind).map((c) => {
              const row = byId.get(c.id)!;
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setEditing({ category: row, kind, parentId: row.parentId })}
                    className={`flex min-h-11 w-full items-center gap-2 px-3 text-left hover:bg-hover md:min-h-9 ${c.depth ? "pl-8" : "font-medium"}`}>
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {row.archived && <Badge>Diarsipkan</Badge>}
                    <span className="text-xs font-normal text-muted tabular-nums">{row.transactionCount || ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {categories.some((c) => c.archived) && (
        <Button variant="ghost" className="justify-self-start" onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Sembunyikan" : "Tampilkan"} yang diarsipkan</Button>
      )}
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing?.category ? "Ubah kategori" : "Tambah kategori"}>
        {editing && <CategoryForm editing={editing} categories={categories} onClose={() => setEditing(null)} />}
      </Dialog>
    </div>
  );
}

function CategoryForm({ editing, categories, onClose }: { editing: Editing; categories: CategoryRow[]; onClose: () => void }) {
  const { category, kind } = editing;
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => start(async () => {
    const r = await fn();
    if (r.ok) onClose();
    else setError(r.error);
  });
  const active = categories.filter((c) => !c.archived && c.kind === kind);
  return (
    <div className="space-y-5">
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const name = String(f.get("name"));
        act(() => (category ? renameCategory(category.id, name) : createCategory({ name, kind, parentId: String(f.get("parent") ?? "") || null })));
      }}>
        <Field label="Nama"><Input name="name" defaultValue={category?.name} required maxLength={60} autoFocus /></Field>
        {!category && (
          <Field label="Di bawah">
            <Select name="parent" defaultValue=""><option value="">Kategori utama</option>{active.filter((c) => !c.parentId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
        )}
        <div className="flex justify-end"><Button variant="primary" type="submit" disabled={pending}>Simpan</Button></div>
      </form>
      {category && (
        <div className="space-y-4 border-t pt-4">
          <div className="flex items-end gap-2">
            <Field label="Gabungkan ke kategori lain" hint="Semua transaksi dan aturannya ikut pindah, lalu kategori ini dihapus." className="flex-1">
              <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Pilih tujuan</option>
                {orderedCategories(active, kind).filter((c) => c.id !== category.id).map((c) => <option key={c.id} value={c.id}>{c.depth ? ` ${c.name}` : c.name}</option>)}
              </Select>
            </Field>
            <Button className="mb-5.5" disabled={pending || !target} onClick={() => act(() => mergeCategory(category.id, target))}>Gabung</Button>
          </div>
          <Button disabled={pending} onClick={() => act(() => archiveCategory(category.id, !category.archived))}>{category.archived ? "Aktifkan lagi" : "Arsipkan"}</Button>
        </div>
      )}
      {error && <Notice tone="negative">{error}</Notice>}
    </div>
  );
}
