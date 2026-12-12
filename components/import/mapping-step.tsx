"use client";
import { useMemo, useState } from "react";
import { formatDate } from "@/lib/dates";
import { parseTable, type Mapping } from "@/lib/import/table";
import { ImportError, type Statement } from "@/lib/import/types";
import { Amount } from "../amount";
import { Button, Check, Field, Input, Notice, Select } from "../ui";

export function MappingStep({ table, initial, onDone, onBack }: {
  table: string[][]; initial: Mapping; onDone: (s: Statement, m: Mapping) => void; onBack: () => void;
}) {
  const [m, setM] = useState(initial);
  const set = (patch: Partial<Mapping>) => setM((old) => ({ ...old, ...patch }));
  const parsed = useMemo((): { statement: Statement } | { error: string } => {
    try {
      return { statement: parseTable(table, m) };
    } catch (e) {
      return { error: e instanceof ImportError ? e.message : "Berkas tidak bisa dibaca." };
    }
  }, [table, m]);

  const width = Math.max(...table.slice(0, 50).map((r) => r.length), 1);
  const columns = Array.from({ length: width }, (_, i) => (table[m.headerRow]?.[i] ?? "").trim() || `Kolom ${i + 1}`);
  const column = (label: string, value: number | null, onChange: (v: number | null) => void, optional = false) => (
    <Field label={label}>
      <Select value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
        <option value="" disabled={!optional}>{optional ? "Tidak ada" : "Pilih kolom"}</option>
        {columns.map((c, i) => <option key={i} value={i}>{c}</option>)}
      </Select>
    </Field>
  );

  return (
    <div className="space-y-5">
      <p className="text-muted">Cocokkan kolom berkas. Pilihan ini diingat untuk rekening ini.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Baris judul kolom">
          <Select value={m.headerRow} onChange={(e) => set({ headerRow: Number(e.target.value) })}>
            {table.slice(0, 30).map((r, i) => <option key={i} value={i}>{i + 1}: {r.filter((c) => c.trim()).join(" | ").slice(0, 60) || "(kosong)"}</option>)}
          </Select>
        </Field>
        {column("Tanggal", m.date, (v) => set({ date: v ?? 0 }))}
        <Field label="Urutan tanggal">
          <Select value={m.dateFormat} onChange={(e) => set({ dateFormat: e.target.value as Mapping["dateFormat"] })}>
            <option value="dmy">Tanggal/bulan/tahun</option><option value="mdy">Bulan/tanggal/tahun</option><option value="ymd">Tahun-bulan-tanggal</option>
          </Select>
        </Field>
        {column("Keterangan", m.description[0] ?? null, (v) => set({ description: v === null ? [] : [v, ...m.description.slice(1)] }))}
        {column("Keterangan tambahan", m.description[1] ?? null, (v) => set({ description: [m.description[0], ...(v === null ? [] : [v])].filter((x) => x !== undefined) }), true)}
        <Field label="Bentuk nominal">
          <Select value={m.mode} onChange={(e) => set({ mode: e.target.value as Mapping["mode"] })}>
            <option value="signed">Satu kolom, minus berarti keluar</option>
            <option value="marker">Satu kolom dengan tanda DB/CR</option>
            <option value="split">Kolom keluar dan masuk terpisah</option>
          </Select>
        </Field>
        {m.mode === "split" ? (
          <>
            {column("Uang keluar (debit)", m.debit, (v) => set({ debit: v }))}
            {column("Uang masuk (kredit)", m.credit, (v) => set({ credit: v }))}
          </>
        ) : column("Nominal", m.amount, (v) => set({ amount: v }))}
        {m.mode === "marker" && column("Kolom DB/CR (jika terpisah)", m.marker, (v) => set({ marker: v }), true)}
        {column("Saldo", m.balance, (v) => set({ balance: v }), true)}
        <Field label="Tahun" hint="Hanya jika tanggal tidak memuat tahun.">
          <Input inputMode="numeric" defaultValue={m.year ?? ""} placeholder="Otomatis" maxLength={4}
            onChange={(e) => set({ year: /^20\d\d$/.test(e.target.value) ? Number(e.target.value) : null })} />
        </Field>
      </div>
      <Check checked={m.invert} onChange={(e) => set({ invert: e.target.checked })} label="Balik tanda plus/minus (umum pada kartu kredit)" />

      {"error" in parsed ? <Notice tone="warning">{parsed.error}</Notice> : (
        <div className="overflow-hidden rounded-lg border">
          <p className="border-b px-4 py-2.5 font-medium">{parsed.statement.rows.length} transaksi terbaca</p>
          <ul className="divide-y">
            {parsed.statement.rows.slice(0, 5).map((r, i) => (
              <li key={i} className="flex gap-4 px-4 py-2"><span className="w-24 shrink-0 text-muted">{formatDate(r.date)}</span><span className="min-w-0 flex-1 truncate">{r.description}</span><Amount sen={r.amount} /></li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex justify-between gap-2">
        <Button variant="ghost" onClick={onBack}>Kembali</Button>
        <Button variant="primary" disabled={"error" in parsed} onClick={() => { if ("statement" in parsed) onDone(parsed.statement, m); }}>Lanjut</Button>
      </div>
    </div>
  );
}
