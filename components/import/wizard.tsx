"use client";
import { FileText, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { previewImport } from "@/app/actions/imports";
import { cn } from "@/lib/cn";
import { isBcaStatement, parseBca } from "@/lib/import/bca";
import { isMandiriStatement, parseMandiri } from "@/lib/import/mandiri";
import { hashFile, readPdf, readTable } from "@/lib/import/read-file";
import { guessMapping, type Mapping } from "@/lib/import/table";
import { ImportError, PasswordNeeded, type Statement } from "@/lib/import/types";
import type { ImportPreview } from "@/lib/services/imports";
import type { FormOptions } from "@/lib/types";
import { Button, Field, Input, Notice, Select } from "../ui";
import { MappingStep } from "./mapping-step";
import { ReviewStep } from "./review-step";

type Loaded = { file: File; hash: string };
type Step =
  | { name: "pick" }
  | { name: "map"; loaded: Loaded; table: string[][]; mapping: Mapping }
  | { name: "done" }
  | { name: "review"; loaded: Loaded; statement: Statement; mapping: Mapping | null; preview: ImportPreview };

export function ImportWizard({ options, templates, initialAccount }: {
  options: FormOptions; templates: Record<string, Mapping>; initialAccount: string | null;
}) {
  const [accountId, setAccountId] = useState(initialAccount ?? options.accounts[0].id);
  const [step, setStep] = useState<Step>({ name: "pick" });
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState<{ id: string; fileName: string }[]>([]);
  const file = files[index] ?? null;
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState("");
  /** Kata sandi yang terakhir berhasil, hanya di memori; e-statement satu bank biasanya sama. */
  const lastPassword = useRef("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const account = options.accounts.find((a) => a.id === accountId)!;

  const clearPrompt = () => { setAskPassword(false); setPassword(""); setError(null); };
  const choose = (list: File[]) => { lastPassword.current = ""; setFiles(list); setIndex(0); setSaved([]); clearPrompt(); };
  /** Kembali ke pilihan berkas tanpa membuang antrean. */
  const back = () => { clearPrompt(); if (files.length === 1) setFiles([]); setStep({ name: "pick" }); };

  /** Lanjut ke berkas berikutnya, atau selesai. */
  async function next(done: { id: string; fileName: string }[]) {
    clearPrompt();
    setSaved(done);
    if (index + 1 < files.length) {
      setIndex(index + 1);
      setStep({ name: "pick" });
      await readFile(files[index + 1], lastPassword.current, true);
    } else if (files.length === 1 && done.length === 1) {
      router.push(`/impor/${done[0].id}`);
    } else {
      setStep({ name: "done" });
    }
  }

  async function toReview(loaded: Loaded, statement: Statement, mapping: Mapping | null) {
    // Rekening dipilih dari nomor di berkas; salah rekening lebih buruk daripada gagal impor.
    const matches = statement.accountLast4 ? options.accounts.filter((a) => a.last4 === statement.accountLast4) : [];
    const target = matches.length === 1 ? matches[0] : account;
    if (statement.accountLast4 && target.last4 && target.last4 !== statement.accountLast4) {
      throw new ImportError(`Berkas ini untuk rekening berakhiran ${statement.accountLast4}, sedangkan ${target.name} berakhiran ${target.last4}. Pilih atau tambah rekening yang sesuai.`);
    }
    setAccountId(target.id);
    const r = await previewImport({ accountId: target.id, fileHash: loaded.hash, statement: { rows: statement.rows, opening: statement.opening, periodStart: statement.periodStart } });
    if (!r.ok) return setError(r.error);
    setPassword("");
    setStep({ name: "review", loaded, statement, mapping, preview: r.data });
  }

  /** `trying`: kata sandi berkas sebelumnya sedang dicoba, jadi kegagalannya bukan salah ketik. */
  async function readFile(file: File, password: string, trying = false) {
    setError(null);
    try {
      const data = await file.arrayBuffer();
      const loaded = { file, hash: await hashFile(data) };
      if (/\.pdf$/i.test(file.name)) {
        const pages = await readPdf(data, password || undefined);
        lastPassword.current = password;
        if (!isBcaStatement(pages)) throw new ImportError("Format PDF ini belum dikenali. Saat ini baru e-statement rekening BCA; untuk bank lain, unduh versi CSV atau Excel.");
        await toReview(loaded, parseBca(pages), null);
      } else if (/\.(csv|txt|xlsx|xls)$/i.test(file.name)) {
        const table = (await readTable(file, data, password || undefined)).filter((r) => r.some((c) => c.trim()));
        lastPassword.current = password;
        if (table.length < 2) throw new ImportError("Berkas ini kosong.");
        if (isMandiriStatement(table)) return await toReview(loaded, parseMandiri(table), null);
        const saved = templates[accountId];
        // Pemetaan lama hanya dipakai bila kolomnya masih ada di berkas ini.
        const fits = saved && (table[saved.headerRow]?.length ?? 0) > Math.max(saved.date, ...saved.description, saved.amount ?? 0, saved.debit ?? 0, saved.credit ?? 0, saved.balance ?? 0);
        setStep({ name: "map", loaded, table, mapping: fits ? saved : guessMapping(table, account.type === "credit_card") });
      } else {
        throw new ImportError("Jenis berkas harus PDF, CSV, atau Excel.");
      }
    } catch (e) {
      if (e instanceof PasswordNeeded) {
        setAskPassword(true);
        setError(e.wrong && !trying ? "Kata sandi salah. Coba lagi." : null);
      } else setError(e instanceof ImportError ? e.message : "Berkas tidak bisa dibaca.");
    }
  }

  if (step.name === "map") {
    return (
      <div className="space-y-4">
        <MappingStep table={step.table} initial={step.mapping} onBack={back} onDone={(statement, mapping) => start(() => toReview(step.loaded, statement, mapping))} />
        {error && <Notice tone="negative">{error}</Notice>}
      </div>
    );
  }
  if (step.name === "review") {
    return <ReviewStep key={step.loaded.hash + index} accountId={accountId} accountName={account.name} fileName={step.loaded.file.name} fileHash={step.loaded.hash} statement={step.statement}
      mapping={step.mapping} preview={step.preview} categories={options.categories} onBack={back}
      onSaved={(id) => start(() => next([...saved, { id, fileName: step.loaded.file.name }]))} />;
  }
  if (step.name === "done") {
    return (
      <div className="space-y-4">
        <p className="text-lg font-semibold">{saved.length} dari {files.length} berkas tersimpan</p>
        {saved.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {saved.map((s) => <li key={s.id}><Link href={`/impor/${s.id}`} className="flex min-h-11 items-center px-4 hover:bg-hover"><span className="truncate">{s.fileName}</span></Link></li>)}
          </ul>
        )}
        <Button variant="primary" onClick={() => { choose([]); setStep({ name: "pick" }); }}>Impor lagi</Button>
      </div>
    );
  }

  return (
    <form className="max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); if (file) start(() => readFile(file, password)); }}>
      {files.length > 1 && <p className="font-medium">Berkas {index + 1} dari {files.length}</p>}
      <Field label="Rekening">
        <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {options.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </Field>
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); choose([...e.dataTransfer.files]); }}
        className={cn("flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-8 text-center hover:border-muted has-focus-visible:border-accent", dragging && "border-accent bg-accent/5")}>
        <FileText className="size-6 text-muted" />
        <span className="max-w-full truncate font-medium">{file ? (files.length > 1 && index === 0 ? `${files.length} berkas: ${file.name}, …` : file.name) : "Pilih atau seret e-statement ke sini"}</span>
        <span className="text-xs text-muted">{file ? "Ketuk untuk mengganti" : "PDF BCA, Excel Mandiri, atau CSV/Excel bank lain. Boleh beberapa sekaligus."}</span>
        <input type="file" multiple accept=".pdf,.csv,.txt,.xlsx,.xls" className="sr-only" onChange={(e) => choose([...(e.target.files ?? [])])} />
      </label>
      {askPassword && (
        <Field label="Kata sandi berkas" hint="Biasanya tercantum di email e-statement dari bank. Hanya dipakai di perangkat ini dan tidak disimpan.">
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="off" />
        </Field>
      )}
      {error && <Notice tone="negative">{error}</Notice>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-xs text-muted"><LockKeyhole className="size-3.5" />Berkas dibaca di perangkat ini, tidak diunggah.</span>
        {files.length > 1 && <Button variant="ghost" disabled={pending} onClick={() => start(() => next(saved))}>Lewati berkas ini</Button>}
        <Button variant="primary" type="submit" disabled={!file || pending || (askPassword && !password)}>{pending ? "Membaca…" : askPassword ? "Buka berkas" : "Baca berkas"}</Button>
      </div>
    </form>
  );
}
