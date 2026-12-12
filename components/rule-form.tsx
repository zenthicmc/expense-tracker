"use client";
import { useEffect, useState, useTransition } from "react";
import { previewRule, saveRule } from "@/app/actions/categories";
import { formatDate } from "@/lib/dates";
import { parseRpInput } from "@/lib/money";
import type { AffectedTx, RuleInput } from "@/lib/services/rules";
import type { FormOptions } from "@/lib/types";
import { Amount } from "./amount";
import { MoneyInput } from "./money-input";
import { ResultSelect, type ResultValue } from "./result-select";
import { Button, Check, Field, Input, Notice, Select } from "./ui";

export function RuleForm({ options, ruleId, initial, onDone, onCancel }: {
  options: Pick<FormOptions, "accounts" | "categories">; ruleId: string | null; initial: Partial<RuleInput>;
  onDone: (changed: number) => void; onCancel: () => void;
}) {
  const [pattern, setPattern] = useState(initial.pattern ?? "");
  const [direction, setDirection] = useState(initial.direction ?? null);
  const [accountId, setAccountId] = useState(initial.accountId ?? null);
  const [min, setMin] = useState(initial.minAmount ?? null);
  const [max, setMax] = useState(initial.maxAmount ?? null);
  const [result, setResult] = useState<ResultValue | null>(initial.setKind ? { kind: initial.setKind, categoryId: initial.categoryId ?? null } : null);
  const [applyOld, setApplyOld] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ key: string; list: AffectedTx[] } | null>(null);
  const [pending, start] = useTransition();

  const input: RuleInput | null = pattern.trim().length >= 2 && result && result.kind !== "gold"
    ? { pattern, direction, accountId, minAmount: min, maxAmount: max, setKind: result.kind, categoryId: result.categoryId } : null;
  const key = input ? JSON.stringify(input) : "";

  useEffect(() => {
    if (!key) return;
    let active = true;
    const timer = setTimeout(async () => {
      const r = await previewRule(JSON.parse(key) as RuleInput, ruleId);
      if (active && r.ok) setPreview({ key, list: r.data });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [key, ruleId]);

  const affected = preview && preview.key === key ? preview.list : null;

  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      if (!input) return setError("Isi kata kunci dan hasilnya.");
      start(async () => {
        const r = await saveRule(input, ruleId, applyOld);
        if (r.ok) onDone(r.data.changed);
        else setError(r.error);
      });
    }}>
      <Field label="Jika deskripsi memuat" hint="Huruf besar/kecil tidak berpengaruh.">
        <Input value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="Contoh: GOFOOD" required minLength={2} />
      </Field>
      <Field label="Maka jadikan">
        <ResultSelect categories={options.categories} value={result} onResult={setResult} direction={direction} gold={false} uncategorized={false} placeholder="Pilih kategori" />
      </Field>
      <details className="rounded-lg border" open={!!(initial.accountId || initial.direction || initial.minAmount || initial.maxAmount)}>
        <summary className="px-3.5 py-2.5 font-medium text-muted">Syarat tambahan</summary>
        <div className="grid gap-4 p-3.5 pt-1 sm:grid-cols-2">
          <Field label="Arah">
            <Select value={direction ?? ""} onChange={(e) => setDirection((e.target.value || null) as "in" | "out" | null)}>
              <option value="">Masuk atau keluar</option><option value="out">Uang keluar</option><option value="in">Uang masuk</option>
            </Select>
          </Field>
          <Field label="Rekening">
            <Select value={accountId ?? ""} onChange={(e) => setAccountId(e.target.value || null)}>
              <option value="">Semua rekening</option>
              {options.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          <Field label="Nominal minimal"><MoneyInput initial={min} onBlur={(e) => setMin(parseRpInput(e.target.value) || null)} /></Field>
          <Field label="Nominal maksimal"><MoneyInput initial={max} onBlur={(e) => setMax(parseRpInput(e.target.value) || null)} /></Field>
        </div>
      </details>

      {affected && affected.length > 0 && (
        <div className="rounded-lg border">
          <div className="px-3.5 py-1">
            <Check checked={applyOld} onChange={(e) => setApplyOld(e.target.checked)} label={`Ubah juga ${affected.length} transaksi lama`} />
          </div>
          <ul className="max-h-40 divide-y overflow-y-auto border-t text-xs">
            {affected.slice(0, 50).map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-3.5 py-2">
                <span className="w-20 shrink-0 text-muted">{formatDate(t.date)}</span>
                <span className="min-w-0 flex-1 truncate">{t.description}</span>
                <Amount sen={t.amount} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {affected && affected.length === 0 && <p className="text-muted">Tidak ada transaksi lama yang berubah.</p>}
      {error && <Notice tone="negative">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Batal</Button>
        <Button variant="primary" type="submit" disabled={pending}>{pending ? "Menyimpan…" : "Simpan aturan"}</Button>
      </div>
    </form>
  );
}
