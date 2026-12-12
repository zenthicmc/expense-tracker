"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import {
  classifyTransactions, createTransaction, deleteTransactions, getPairOptions, pairTransactions, unpairTransaction, updateTransaction,
} from "@/app/actions/transactions";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { TX_EVENT } from "@/lib/events";
import { parseRpInput } from "@/lib/money";
import type { PairOption, TxInput, TxRow } from "@/lib/services/transactions";
import { suggestPattern } from "@/lib/text";
import type { FormOptions } from "@/lib/types";
import { Amount } from "../amount";
import { Dialog } from "../dialog";
import { Money } from "../money";
import { MoneyInput } from "../money-input";
import { CategorySelect, ResultSelect, type ResultValue } from "../result-select";
import { RuleForm } from "../rule-form";
import { SplitForm } from "./split-form";
import { Button, buttonClass, Check, Field, Input, Notice, Select } from "../ui";

type View = { key: number; tx: TxRow | null; offer?: { description: string; result: ResultValue }; split?: boolean };

/** Satu dialog untuk seluruh aplikasi; dibuka lewat openTxDialog(). */
export function TxDialog({ options }: { options: FormOptions }) {
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    const onOpen = (e: Event) => setView({ key: Date.now(), tx: (e as CustomEvent<TxRow | undefined>).detail ?? null });
    window.addEventListener(TX_EVENT, onOpen);
    return () => window.removeEventListener(TX_EVENT, onOpen);
  }, []);
  const close = () => setView(null);

  const title = !view ? "Transaksi" : view.split ? "Pecah transaksi" : view.offer ? "Buat aturan otomatis?" : view.tx ? "Rincian transaksi" : "Tambah transaksi";
  const locked = view?.tx && (view.tx.source === "import" || view.tx.pairSource === "import");
  return (
    <Dialog open={view !== null} onClose={close} title={title}>
      {view?.split && view.tx ? (
        <SplitForm tx={view.tx} categories={options.categories} onDone={close} onCancel={() => setView({ ...view, split: false })} />
      ) : view?.offer ? (
        <div className="space-y-4">
          <p className="text-muted">Kategori tersimpan. Dengan aturan, transaksi serupa berikutnya terisi sendiri.</p>
          <RuleForm options={options} ruleId={null} onDone={close} onCancel={close}
            initial={{ pattern: suggestPattern(view.offer.description), setKind: view.offer.result.kind as "income" | "expense" | "transfer", categoryId: view.offer.result.categoryId }} />
        </div>
      ) : view && options.accounts.length === 0 && !view.tx ? (
        <div className="space-y-4 text-center">
          <p>Tambah rekening terlebih dahulu, misalnya BCA atau Tunai.</p>
          <Link href="/rekening" onClick={close} className={buttonClass("primary")}>Ke halaman Rekening</Link>
        </div>
      ) : view && locked ? (
        <ImportedForm key={view.key} tx={view.tx!} options={options} onClose={close}
          onOffer={(offer) => setView({ ...view, offer })} onSplit={() => setView({ ...view, split: true })} />
      ) : view ? (
        <ManualForm key={view.key} tx={view.tx} options={options} onClose={close} onSplit={() => setView({ ...view, split: true })} />
      ) : null}
    </Dialog>
  );
}

type FormKind = TxInput["kind"];
const TABS: { kind: FormKind; label: string }[] = [
  { kind: "expense", label: "Keluar" }, { kind: "income", label: "Masuk" }, { kind: "transfer", label: "Transfer" },
];

function DeleteButton({ tx, onDone, onError }: { tx: TxRow; onDone: () => void; onError: (e: string) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  if (!confirming) return <Button variant="ghost" onClick={() => setConfirming(true)} className="text-negative">Hapus</Button>;
  return (
    <Button variant="danger" disabled={pending} onClick={() => start(async () => {
      const r = await deleteTransactions([tx.id]);
      if (r.ok) onDone();
      else onError(r.error);
    })}>{tx.pairId ? "Hapus kedua sisi transfer?" : "Yakin hapus?"}</Button>
  );
}

function SplitSummary({ tx, onSplit }: { tx: TxRow; onSplit: () => void }) {
  if (!tx.splits.length) return <Button variant="ghost" className="-ml-3.5" onClick={onSplit}>Pecah ke beberapa kategori</Button>;
  return (
    <div className="rounded-lg border p-3.5">
      <div className="mb-2 flex items-center justify-between gap-3"><span className="font-medium">Dipecah</span><Button onClick={onSplit}>Ubah pecahan</Button></div>
      <ul className="space-y-1">{tx.splits.map((s) => <li key={s.categoryId} className="flex justify-between gap-3"><span className="truncate text-muted">{s.categoryName}</span><Money sen={Math.abs(s.amount)} /></li>)}</ul>
    </div>
  );
}

function ManualForm({ tx, options, onClose, onSplit }: { tx: TxRow | null; options: FormOptions; onClose: () => void; onSplit: () => void }) {
  const initialKind: FormKind = !tx ? "expense" : tx.gold ? "gold" : tx.kind;
  const [kind, setKind] = useState<FormKind>(initialKind);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const outLeg = tx?.kind === "transfer" && tx.pairId && tx.amount > 0 ? tx.pairAccountId : tx?.accountId;
  const inLeg = tx?.kind === "transfer" && tx.pairId ? (tx.amount > 0 ? tx.accountId : tx.pairAccountId) : null;
  // Rekening yang sudah diarsipkan tetap harus muncul saat mengubah transaksi lamanya.
  const accounts = [...options.accounts];
  for (const [id, name] of [[tx?.accountId, tx?.accountName], [tx?.pairAccountId, tx?.pairAccountName]]) {
    if (id && name && !accounts.some((a) => a.id === id)) accounts.push({ id, name, type: "bank", last4: null });
  }
  const accountOptions = accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>);

  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const text = (name: string) => String(f.get(name) ?? "").trim();
      const amount = parseRpInput(text("amount"));
      if (!amount) return setError("Isi nominalnya.");
      const base = { accountId: text("account"), date: text("date"), description: text("description"), note: text("note") || null };
      const input: TxInput =
        kind === "transfer" ? { kind, ...base, toAccountId: text("to"), amount }
        : kind === "gold" ? { kind, ...base, side: text("side") === "sell" ? "sell" : "buy", amount }
        : kind === "adjustment" ? { kind, ...base, amount: text("sign") === "-" ? -amount : amount }
        : { kind, ...base, amount, categoryId: text("category") || null, refund: kind === "expense" && f.get("refund") === "on" };
      start(async () => {
        const r = tx ? await updateTransaction(tx.id, input) : await createTransaction(input);
        if (r.ok) onClose();
        else setError(r.error);
      });
    }}>
      <div role="radiogroup" aria-label="Jenis transaksi" className="grid grid-cols-4 gap-1 rounded-lg bg-hover p-1">
        {TABS.map((t) => (
          <button key={t.kind} type="button" role="radio" aria-checked={kind === t.kind} onClick={() => setKind(t.kind)}
            className={cn("min-h-10 rounded-md font-medium md:min-h-8", kind === t.kind ? "bg-card shadow-xs dark:bg-background" : "text-muted")}>{t.label}</button>
        ))}
        <button type="button" role="radio" aria-checked={kind === "gold" || kind === "adjustment"} onClick={() => setKind("gold")}
          className={cn("min-h-10 rounded-md font-medium md:min-h-8", kind === "gold" || kind === "adjustment" ? "bg-card shadow-xs dark:bg-background" : "text-muted")}>Lainnya</button>
      </div>
      {(kind === "gold" || kind === "adjustment") && (
        <Field label="Jenis">
          <Select value={kind} onChange={(e) => setKind(e.target.value as FormKind)}>
            <option value="gold">Beli/jual emas</option><option value="adjustment">Penyesuaian saldo</option>
          </Select>
        </Field>
      )}
      <Field label="Nominal">
        <MoneyInput name="amount" initial={tx ? Math.abs(tx.amount) : null} autoFocus={!tx} required className="text-lg font-semibold md:text-lg" />
      </Field>
      {kind === "gold" && (
        <Field label="Transaksi"><Select name="side" defaultValue={tx && tx.amount > 0 ? "sell" : "buy"}><option value="buy">Beli emas</option><option value="sell">Jual emas</option></Select></Field>
      )}
      {kind === "adjustment" && (
        <Field label="Arah"><Select name="sign" defaultValue={tx && tx.amount < 0 ? "-" : "+"}><option value="+">Tambah saldo</option><option value="-">Kurangi saldo</option></Select></Field>
      )}
      {(kind === "income" || kind === "expense") && !(tx?.splits.length && tx.kind === kind) && (
        <Field label="Kategori" key={kind}>
          <CategorySelect name="category" categories={options.categories} kind={kind} defaultValue={tx?.kind === kind ? (tx.categoryId ?? "") : ""} />
        </Field>
      )}
      {tx && tx.kind === kind && (kind === "income" || kind === "expense") && <SplitSummary tx={tx} onSplit={onSplit} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label={kind === "transfer" ? "Dari" : "Rekening"}><Select name="account" defaultValue={outLeg ?? undefined}>{accountOptions}</Select></Field>
        {kind === "transfer" && <Field label="Ke"><Select name="to" defaultValue={inLeg ?? accounts[1]?.id}>{accountOptions}</Select></Field>}
        <Field label="Tanggal" className={kind === "transfer" ? "col-span-2" : undefined}><Input name="date" type="date" defaultValue={tx?.date ?? options.today} required /></Field>
      </div>
      <Field label="Deskripsi"><Input name="description" defaultValue={tx?.description} maxLength={300} placeholder="Opsional" /></Field>
      <details className="group" open={!!tx?.note || (tx?.kind === "expense" && tx.amount > 0)}>
        <summary className="py-1 font-medium text-muted">Catatan{kind === "expense" && " & pengembalian dana"}</summary>
        <div className="space-y-3 pt-2">
          <Input name="note" aria-label="Catatan" defaultValue={tx?.note ?? ""} maxLength={1000} placeholder="Catatan" />
          {kind === "expense" && <Check name="refund" defaultChecked={tx?.kind === "expense" && tx.amount > 0} label="Ini pengembalian dana" />}
        </div>
      </details>
      {error && <Notice tone="negative">{error}</Notice>}
      <div className="flex items-center justify-between gap-2">
        {tx ? <DeleteButton tx={tx} onDone={onClose} onError={setError} /> : <span />}
        <Button variant="primary" type="submit" disabled={pending} className="min-w-28">{pending ? "Menyimpan…" : "Simpan"}</Button>
      </div>
    </form>
  );
}

function ImportedForm({ tx, options, onClose, onOffer, onSplit }: {
  tx: TxRow; options: FormOptions; onClose: () => void; onOffer: (offer: { description: string; result: ResultValue }) => void; onSplit: () => void;
}) {
  const original: ResultValue = { kind: tx.gold ? "gold" : (tx.kind as ResultValue["kind"]), categoryId: tx.categoryId };
  const [result, setResult] = useState(original);
  const [note, setNote] = useState(tx.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pairs, setPairs] = useState<PairOption[] | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after = onClose) => start(async () => {
    const r = await fn();
    if (r.ok) after();
    else setError(r.error);
  });
  const changed = result.kind !== original.kind || result.categoryId !== original.categoryId;

  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      act(() => classifyTransactions([tx.id], result, note), () => {
        const worthRule = changed && tx.source === "import" && suggestPattern(tx.description) !== "" && (result.categoryId !== null || result.kind === "transfer");
        if (worthRule) onOffer({ description: tx.description, result });
        else onClose();
      });
    }}>
      <div className="rounded-lg bg-hover p-4">
        <Amount sen={tx.amount} kind={tx.kind} className="text-xl font-semibold" />
        <p className="mt-1 break-words">{tx.description}</p>
        <p className="mt-1 text-muted">{formatDate(tx.date)} · {tx.accountName}{tx.source === "import" && " · dari e-statement"}</p>
      </div>
      {tx.pairId ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border p-3.5">
          <p>{tx.amount < 0 ? "Transfer ke" : "Transfer dari"} <strong>{tx.pairAccountName}</strong></p>
          <Button disabled={pending} onClick={() => act(() => unpairTransaction(tx.id))}>Lepas pasangan</Button>
        </div>
      ) : (
        <>
          {tx.splits.length === 0 && <Field label="Kategori">
            <ResultSelect categories={options.categories} value={result} onResult={setResult} direction={tx.amount > 0 ? "in" : "out"} />
          </Field>}
          {(tx.kind === "income" || tx.kind === "expense") && <SplitSummary tx={tx} onSplit={onSplit} />}
          {result.kind === "transfer" && (
            <div className="space-y-2">
              {pairs === null ? (
                <Button disabled={pending} onClick={() => start(async () => {
                  const r = await getPairOptions(tx.id);
                  if (r.ok) setPairs(r.data);
                  else setError(r.error);
                })}>Cari pasangan transfer</Button>
              ) : pairs.length === 0 ? (
                <p className="text-muted">Belum ada transaksi yang cocok di rekening lain. Anda bisa memasangkannya nanti.</p>
              ) : pairs.map((p) => (
                <button key={p.id} type="button" disabled={pending} onClick={() => act(() => pairTransactions(tx.id, p.id))}
                  className="flex min-h-11 w-full items-center gap-3 rounded-lg border px-3.5 py-2 text-left hover:bg-hover">
                  <span className="min-w-0 flex-1"><span className="block font-medium">{p.accountName}</span>
                    <span className="block truncate text-xs text-muted">{formatDate(p.date)} · {p.description || "Tanpa deskripsi"}</span></span>
                  <Amount sen={p.amount} kind="transfer" />
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <Field label="Catatan"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Opsional" /></Field>
      {error && <Notice tone="negative">{error}</Notice>}
      <div className="flex items-center justify-between gap-2">
        <DeleteButton tx={tx} onDone={onClose} onError={setError} />
        <Button variant="primary" type="submit" disabled={pending} className="min-w-28">{pending ? "Menyimpan…" : "Simpan"}</Button>
      </div>
    </form>
  );
}
