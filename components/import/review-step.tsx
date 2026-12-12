"use client";
import { useState, useTransition } from "react";
import { commitImport } from "@/app/actions/imports";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import type { Mapping } from "@/lib/import/table";
import { reconcile, type Statement } from "@/lib/import/types";
import type { CommitRow, ImportPreview } from "@/lib/services/imports";
import type { CategoryOption } from "@/lib/types";
import { Amount } from "../amount";
import { Money } from "../money";
import { ResultSelect } from "../result-select";
import { Badge, Button, Check, Notice, Select } from "../ui";

type Decision = {
  /** null: pengguna belum memutuskan. */
  action: CommitRow["action"] | null;
  kind: CommitRow["kind"]; gold: boolean; categoryId: string | null; byRule: boolean; pairId: string | null;
};
type Tab = "decide" | "new" | "skip" | "all";
const VIEW_SIZE = 100;

export function ReviewStep({ accountId, accountName, fileName, fileHash, statement, mapping, preview, categories, onBack, onSaved }: {
  accountId: string; accountName: string; fileName: string; fileHash: string; statement: Statement; mapping: Mapping | null;
  preview: ImportPreview; categories: CategoryOption[]; onBack: () => void; onSaved: (batchId: string) => void;
}) {
  const [batchId] = useState(() => crypto.randomUUID());
  const [rows, setRows] = useState<Decision[]>(() => preview.rows.map((p) => ({
    action: p.match.status === "new" ? "insert" : p.match.status === "duplicate" ? "skip" : null,
    kind: p.kind, gold: false, categoryId: p.categoryId, byRule: p.byRule, pairId: p.pairSuggested,
  })));
  const needsDecision = (i: number) => preview.rows[i].match.status === "similar" || preview.rows[i].match.status === "manual";
  const [tab, setTab] = useState<Tab>(() => (preview.rows.some((_, i) => needsDecision(i)) ? "decide" : "new"));
  const [limit, setLimit] = useState(VIEW_SIZE);
  const [useOpening, setUseOpening] = useState(preview.suggestOpening === "new_account");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const set = (i: number, patch: Partial<Decision>) => setRows((old) => old.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const check = reconcile(statement);
  const undecided = rows.filter((r) => r.action === null).length;
  const count = (a: CommitRow["action"]) => rows.filter((r) => r.action === a).length;
  const inTab: Record<Tab, (i: number) => boolean> = {
    decide: needsDecision,
    new: (i) => preview.rows[i].match.status === "new",
    skip: (i) => preview.rows[i].match.status === "duplicate",
    all: () => true,
  };
  const indexes = rows.map((_, i) => i);
  const tabs = ([["decide", "Perlu keputusan"], ["new", "Baru"], ["skip", "Sudah ada"], ["all", "Semua"]] as const)
    .map(([id, label]) => ({ id, label, n: indexes.filter(inTab[id]).length })).filter((t) => t.n > 0);
  const shown = indexes.filter(inTab[tab]);

  const save = () => start(async () => {
    setError(null);
    const r = await commitImport({
      batchId, accountId, fileName: fileName.slice(0, 200), fileHash, source: statement.source, opening: statement.opening, closing: statement.closing,
      periodStart: statement.periodStart, periodEnd: statement.periodEnd, useStatementOpening: useOpening, confirmMismatch: confirmed, mapping,
      rows: statement.rows.map((row, i): CommitRow => {
        const d = rows[i];
        const match = preview.rows[i].match;
        return {
          ...row, action: d.action ?? "skip", mergeId: d.action === "merge" && match.status === "manual" ? match.matchId : null,
          kind: d.kind, gold: d.gold, categoryId: d.categoryId, categorySource: d.byRule ? "rule" : d.categoryId || d.kind === "transfer" ? "manual" : null,
          pairId: d.action === "insert" ? d.pairId : null,
        };
      }),
    });
    if (r.ok) onSaved(batchId);
    else setError(r.error);
  });

  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{accountName}, {formatDate(statement.periodStart)} – {formatDate(statement.periodEnd)}</p>
      <div className="space-y-2">
        {check.status === "cocok" && <Notice tone="positive"><strong>Saldo cocok.</strong> Saldo awal <Money sen={statement.opening!} /> + mutasi = saldo akhir <Money sen={statement.closing!} />.</Notice>}
        {check.status === "belum_cocok" && (
          <Notice tone="warning">
            <strong>Saldo belum cocok, selisih <Amount sen={check.difference!} />.</strong> Kemungkinan ada baris yang salah atau tidak terbaca. Periksa dulu sebelum menyimpan.
            <Check checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} label="Saya mengerti, simpan apa adanya" />
          </Notice>
        )}
        {check.status === "tidak_bisa_dicek" && <Notice>Berkas ini tidak memuat saldo, jadi kelengkapannya tidak bisa dicek.</Notice>}
        {statement.warnings.length > 0 && <Notice tone="warning"><ul className="list-disc space-y-0.5 pl-4">{statement.warnings.slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}</ul></Notice>}
        {preview.sameFile && <Notice>Berkas ini pernah diimpor. Transaksi yang sudah ada otomatis dilewati.</Notice>}
        {preview.suggestOpening && (
          <Notice><Check checked={useOpening} onChange={(e) => setUseOpening(e.target.checked)}
            label={<>Jadikan <Money sen={statement.opening!} /> per {formatDate(statement.periodStart)} sebagai saldo awal {accountName}</>} /></Notice>
        )}
      </div>

      <div className="flex gap-1 overflow-x-auto border-b">
        {tabs.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => { setTab(t.id); setLimit(VIEW_SIZE); }}
            className={cn("-mb-px min-h-11 border-b-2 px-3 font-medium whitespace-nowrap", tab === t.id ? "border-accent text-accent" : "border-transparent text-muted hover:text-foreground")}>
            {t.label} <span className="tabular-nums">{t.n}</span>
          </button>
        ))}
      </div>

      <ul className="divide-y">
        {shown.slice(0, limit).map((i) => (
          <Row key={i} row={statement.rows[i]} preview={preview} index={i} decision={rows[i]} categories={categories}
            takenPairs={rows.flatMap((r, n) => (n !== i && r.pairId && r.action === "insert" ? [r.pairId] : []))} onChange={(p) => set(i, p)} />
        ))}
      </ul>
      {shown.length > limit && <div className="text-center"><Button onClick={() => setLimit(limit + VIEW_SIZE)}>Tampilkan {Math.min(VIEW_SIZE, shown.length - limit)} lagi</Button></div>}

      {error && <Notice tone="negative">{error}</Notice>}
      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] -mx-4 -mb-4 flex flex-wrap items-center gap-2 rounded-b-xl border-t bg-card p-4 md:bottom-0 md:-mx-5 md:-mb-5">
        <Button variant="ghost" onClick={onBack} disabled={pending}>Batal</Button>
        <p className="mr-auto text-muted">
          {undecided > 0 ? <span className="text-warning">{undecided} baris perlu keputusan</span> : `${count("insert")} ditambah, ${count("merge")} digabung, ${count("skip")} dilewati`}
        </p>
        <Button variant="primary" className="max-sm:w-full" disabled={pending || undecided > 0 || (check.status === "belum_cocok" && !confirmed)} onClick={save}>{pending ? "Menyimpan…" : "Simpan impor"}</Button>
      </div>
    </div>
  );
}

function Row({ row, preview, index, decision: d, categories, takenPairs, onChange }: {
  row: Statement["rows"][number]; preview: ImportPreview; index: number; decision: Decision; categories: CategoryOption[];
  takenPairs: string[]; onChange: (p: Partial<Decision>) => void;
}) {
  const p = preview.rows[index];
  const match = p.match;
  const old = match.status === "new" ? null : preview.related[match.matchId];
  const isInsert = d.action === "insert";
  return (
    <li className={cn("grid gap-x-4 gap-y-2 py-3 lg:grid-cols-[minmax(0,1fr)_9rem_11rem_16rem] lg:items-start", d.action === "skip" && "opacity-60")}>
      <div className="min-w-0">
        <p className="break-words">{row.description || "Tanpa deskripsi"}</p>
        <p className="text-xs text-muted">{formatDate(row.date)}</p>
        {old && match.status !== "duplicate" && (
          <p className="mt-1 text-xs text-warning">
            {match.status === "similar" ? "Mirip yang sudah diimpor: " : "Mirip catatan manual: "}{formatDate(old.date)} · {old.description || old.note || "tanpa deskripsi"}
          </p>
        )}
        {match.status === "duplicate" && <Badge className="mt-1">Sudah ada</Badge>}
      </div>
      <p className="lg:pt-2 lg:text-right"><Amount sen={row.amount} kind={d.kind} className="font-medium" /></p>
      <Select aria-label="Tindakan" value={d.action ?? ""} onChange={(e) => onChange({ action: e.target.value as CommitRow["action"] })}
        className={cn(d.action === null && "border-warning")}>
        {d.action === null && <option value="" disabled>Pilih tindakan</option>}
        {match.status === "manual" && <option value="merge">Gabungkan</option>}
        <option value="insert">{match.status === "new" ? "Tambah" : "Tambah sebagai baru"}</option>
        <option value="skip">Lewati</option>
      </Select>
      <div className="space-y-2">
        {isInsert && p.pairCandidates.length > 0 && (
          <Select aria-label="Pasangan transfer" value={d.pairId ?? ""} onChange={(e) => {
            const pairId = e.target.value || null;
            onChange(pairId ? { pairId, kind: "transfer", gold: false, categoryId: null, byRule: false } : { pairId: null, kind: row.amount > 0 ? "income" : "expense", byRule: false });
          }}>
            <option value="">Bukan transfer</option>
            {p.pairCandidates.map((id) => {
              const t = preview.related[id];
              return <option key={id} value={id} disabled={takenPairs.includes(id)}>Transfer: {t.accountName}, {formatDate(t.date)}{t.description && ` (${t.description.slice(0, 30)})`}</option>;
            })}
          </Select>
        )}
        {isInsert && !d.pairId && (
          <ResultSelect aria-label="Kategori" categories={categories} direction={row.amount > 0 ? "in" : "out"}
            value={{ kind: d.gold ? "gold" : d.kind, categoryId: d.categoryId }}
            onResult={(v) => onChange({ kind: v.kind === "gold" ? "transfer" : v.kind, gold: v.kind === "gold", categoryId: v.categoryId, byRule: false })} />
        )}
      </div>
    </li>
  );
}
