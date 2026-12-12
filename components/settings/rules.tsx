"use client";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteRule, moveRule } from "@/app/actions/categories";
import { formatRp } from "@/lib/money";
import type { RuleRow } from "@/lib/services/rules";
import type { FormOptions } from "@/lib/types";
import { Dialog } from "../dialog";
import { RuleForm } from "../rule-form";
import { Button } from "../ui";

export function RuleManager({ rules, options }: { rules: RuleRow[]; options: FormOptions }) {
  const [editing, setEditing] = useState<RuleRow | "new" | null>(null);
  const [pending, start] = useTransition();
  const conditions = (r: RuleRow) => [
    r.direction === "in" && "uang masuk", r.direction === "out" && "uang keluar", r.accountName,
    r.minAmount !== null && `min. ${formatRp(r.minAmount)}`, r.maxAmount !== null && `maks. ${formatRp(r.maxAmount)}`,
  ].filter(Boolean).join(" · ");
  const icon = "grid size-11 place-items-center rounded-lg text-muted hover:bg-hover hover:text-foreground disabled:opacity-30 md:size-8 [&_svg]:size-4";
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted">Dibaca dari atas; aturan pertama yang cocok dipakai.</p>
        <Button onClick={() => setEditing("new")}><Plus />Tambah aturan</Button>
      </div>
      {rules.length > 0 && (
        <ul className="divide-y rounded-lg border" aria-busy={pending}>
          {rules.map((r, i) => (
            <li key={r.id} className="flex items-center gap-1 pr-2">
              <button type="button" onClick={() => setEditing(r)} className="min-h-12 min-w-0 flex-1 px-3 py-2 text-left hover:bg-hover">
                <span className="block truncate"><span className="font-medium">{r.pattern}</span> <span className="text-muted">→</span> {r.setKind === "transfer" ? "Transfer" : r.categoryName}</span>
                {conditions(r) && <span className="block truncate text-xs text-muted">{conditions(r)}</span>}
              </button>
              <button type="button" className={icon} disabled={pending || i === 0} aria-label={`Naikkan ${r.pattern}`} onClick={() => start(async () => { await moveRule(r.id, "up"); })}><ArrowUp /></button>
              <button type="button" className={icon} disabled={pending || i === rules.length - 1} aria-label={`Turunkan ${r.pattern}`} onClick={() => start(async () => { await moveRule(r.id, "down"); })}><ArrowDown /></button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Tambah aturan" : "Ubah aturan"}>
        {editing && (
          <div className="space-y-4">
            <RuleForm options={options} ruleId={editing === "new" ? null : editing.id} initial={editing === "new" ? {} : editing} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />
            {editing !== "new" && (
              <div className="border-t pt-4">
                <Button variant="danger" disabled={pending} onClick={() => start(async () => { await deleteRule(editing.id); setEditing(null); })}>Hapus aturan</Button>
                <p className="mt-2 text-xs text-muted">Transaksi yang sudah terkategori tidak berubah.</p>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
