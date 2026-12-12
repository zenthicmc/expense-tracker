"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { archiveHolding, deleteHolding, deletePrice, deleteTrade, saveHolding, savePrices, saveTrade } from "@/app/actions/gold";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { formatGram, GOLD_FORM_LABEL, GOLD_FORMS, goldValue, gramToDb, parseGram, perGram, TRADE_LABEL, TRADE_TYPES, type GoldForm, type TradeType } from "@/lib/gold";
import { formatNumber, formatRp, parseRpInput } from "@/lib/money";
import type { GoldTx, HoldingSummary, TradeInput, TradeRow } from "@/lib/services/gold";
import type { AccountOption } from "@/lib/types";
import { Dialog } from "../dialog";
import { Money } from "../money";
import { MoneyInput } from "../money-input";
import { Button, Check, Field, Input, Notice, Select } from "../ui";

type Act = { ok: true } | { ok: false; error: string };

function useAct(onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<Act>, after = onDone) => start(async () => {
    const r = await fn();
    if (r.ok) after();
    else setError(r.error);
  });
  return { error, setError, pending, act };
}

function DialogButton({ label, title, variant, className, children }: {
  label: ReactNode; title: string; variant?: "primary" | "secondary" | "ghost"; className?: string; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} className={className} onClick={() => setOpen(true)}>{label}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>{children(() => setOpen(false))}</Dialog>
    </>
  );
}

const Actions = ({ pending, onCancel, left, label = "Simpan" }: { pending: boolean; onCancel: () => void; left?: ReactNode; label?: string }) => (
  <div className="flex items-center justify-between gap-2">
    {left ?? <span />}
    <div className="flex gap-2">
      <Button variant="ghost" onClick={onCancel}>Batal</Button>
      <Button variant="primary" type="submit" disabled={pending}>{pending ? "Menyimpan…" : label}</Button>
    </div>
  </div>
);

// --- Simpanan emas ---

function HoldingForm({ holding, onClose }: { holding: HoldingSummary | null; onClose: () => void }) {
  const { error, pending, act } = useAct(onClose);
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const text = (n: string) => String(f.get(n) ?? "").trim();
      act(() => saveHolding(holding?.id ?? null, { name: text("name"), form: text("form") as GoldForm, brand: text("brand") || null, location: text("location") || null }));
    }}>
      <Field label="Nama"><Input name="name" defaultValue={holding?.name} placeholder="Contoh: Antam di rumah" required maxLength={60} /></Field>
      <Field label="Bentuk"><Select name="form" defaultValue={holding?.form ?? "physical"}>{GOLD_FORMS.map((f) => <option key={f} value={f}>{GOLD_FORM_LABEL[f]}</option>)}</Select></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Merek"><Input name="brand" defaultValue={holding?.brand ?? ""} placeholder="Opsional" maxLength={60} /></Field>
        <Field label="Tempat simpan"><Input name="location" defaultValue={holding?.location ?? ""} placeholder="Opsional" maxLength={60} /></Field>
      </div>
      {error && <Notice tone="negative">{error}</Notice>}
      <Actions pending={pending} onCancel={onClose} />
    </form>
  );
}

export function AddHoldingButton({ primary }: { primary?: boolean }) {
  return (
    <DialogButton label={<><Plus />Tambah simpanan</>} title="Tambah simpanan emas" variant={primary ? "primary" : "secondary"}>
      {(close) => <HoldingForm holding={null} onClose={close} />}
    </DialogButton>
  );
}

export function HoldingActions({ holding }: { holding: HoldingSummary }) {
  const router = useRouter();
  const { error, pending, act } = useAct(() => {});
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <DialogButton label="Ubah" title="Ubah simpanan emas">{(close) => <HoldingForm holding={holding} onClose={close} />}</DialogButton>
        <Button disabled={pending} onClick={() => act(() => archiveHolding(holding.id, !holding.archived))}>{holding.archived ? "Aktifkan lagi" : "Arsipkan"}</Button>
        {holding.tradeCount === 0 && <Button variant="danger" disabled={pending} onClick={() => act(() => deleteHolding(holding.id), () => router.push("/portofolio"))}>Hapus</Button>}
      </div>
      {error && <Notice tone="negative">{error}</Notice>}
    </div>
  );
}

// --- Beli, jual, posisi awal ---

type TradeFormProps = {
  holdings: Pick<HoldingSummary, "id" | "name" | "grams">[]; accounts: AccountOption[]; goldTx: GoldTx[]; today: string;
  trade?: TradeRow; holdingId?: string; fromTx?: GoldTx; onClose: () => void;
};

function TradeForm({ holdings, accounts, goldTx, today, trade, holdingId, fromTx, onClose }: TradeFormProps) {
  const [type, setType] = useState<TradeType>(trade?.type ?? (fromTx && fromTx.amount > 0 ? "sell" : "buy"));
  const [grams, setGrams] = useState(trade ? gramToDb(trade.grams).replace(/\.?0+$/, "").replace(".", ",") : "");
  const [byTotal, setByTotal] = useState(!!trade || !!fromTx);
  const [value, setValue] = useState<number | null>(trade?.amount ?? (fromTx ? Math.abs(fromTx.amount) : null));
  const { error, setError, pending, act } = useAct(onClose);
  const [confirming, setConfirming] = useState(false);
  const [alsoTx, setAlsoTx] = useState(true);

  const units = parseGram(grams);
  const derived = units && value ? (byTotal ? `${formatRp(perGram(value, units))} per gram` : `Total ${formatRp(goldValue(units, value))}`) : null;
  // Mutasi yang arahnya sesuai: keluar untuk beli, masuk untuk jual.
  const matching = goldTx.filter((t) => t.amount < 0 === (type === "buy"));
  const linked = trade?.transaction && trade.type === type ? trade.transaction : null;
  const manualLinked = trade?.transaction?.source === "manual";

  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const text = (n: string) => String(f.get(n) ?? "").trim();
      if (!units) return setError("Isi beratnya, misalnya 1,25. Maksimal 4 angka di belakang koma.");
      if (!value) return setError(byTotal ? "Isi total harganya." : "Isi harga per gramnya.");
      const fee = text("fee") ? parseRpInput(text("fee")) : 0;
      if (fee === null) return setError("Biayanya tidak valid.");
      const [mode, id] = text("cash").split(":");
      const cash: TradeInput["cash"] = type === "opening" || !id ? { mode: "none" } : mode === "new" ? { mode: "new", accountId: id } : { mode: "existing", transactionId: id };
      act(() => saveTrade(trade?.id ?? null, {
        holdingId: text("holding"), type, date: text("date"), grams: units, amount: byTotal ? value : goldValue(units, value), fee, note: text("note") || null, cash,
      }));
    }}>
      <div role="radiogroup" aria-label="Jenis" className="grid grid-cols-3 gap-1 rounded-lg bg-hover p-1">
        {(["buy", "sell", "opening"] as const satisfies readonly (typeof TRADE_TYPES)[number][]).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}
            className={cn("min-h-10 rounded-md font-medium md:min-h-8", type === t ? "bg-card shadow-xs dark:bg-background" : "text-muted")}>{TRADE_LABEL[t]}</button>
        ))}
      </div>
      {type === "opening" && <p className="text-muted">Untuk emas yang sudah dimiliki sebelum mulai memakai aplikasi ini.</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Simpanan" className={trade ? "col-span-2" : undefined}>
          {trade ? (
            <><input type="hidden" name="holding" value={holdingId} /><Input value={holdings.find((h) => h.id === holdingId)?.name ?? ""} disabled readOnly /></>
          ) : (
            <Select name="holding" defaultValue={holdingId ?? holdings[0]?.id}>{holdings.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>
          )}
        </Field>
        <Field label="Tanggal"><Input name="date" type="date" defaultValue={trade?.date ?? fromTx?.date ?? today} required /></Field>
        <Field label="Berat (gram)"><Input value={grams} onChange={(e) => setGrams(e.target.value)} inputMode="decimal" placeholder="Contoh: 1,25" autoComplete="off" required /></Field>
        <Field label="Diisi sebagai">
          <Select value={byTotal ? "total" : "gram"} onChange={(e) => setByTotal(e.target.value === "total")}><option value="gram">Harga per gram</option><option value="total">Total harga</option></Select>
        </Field>
        <Field label={byTotal ? (type === "opening" ? "Total modal" : "Total harga") : "Harga per gram"} hint={derived}>
          <MoneyInput key={trade?.id} initial={value} onSen={setValue} required />
        </Field>
      </div>
      <Field label={type === "sell" ? "Biaya jual" : "Biaya tambahan"} hint={fromTx ? "Jika biaya sudah termasuk di total, biarkan kosong." : undefined}>
        <MoneyInput name="fee" initial={trade?.fee ?? null} placeholder="0" />
      </Field>
      {type !== "opening" && (
        <Field key={type} label={type === "buy" ? "Dibayar dari" : "Uangnya masuk ke"} hint="Jika pembayarannya akan muncul di e-statement, pilih “Jangan catat” dulu, lalu hubungkan setelah diimpor.">
          <Select name="cash" defaultValue={linked ? `tx:${linked.id}` : fromTx ? `tx:${fromTx.id}` : ""}>
            <option value="">Jangan catat di rekening</option>
            {(linked || matching.length > 0) && (
              <optgroup label="Hubungkan ke mutasi yang ada">
                {linked && <option value={`tx:${linked.id}`}>{formatDate(linked.date)} · {linked.accountName} · Rp {formatNumber(linked.amount)}</option>}
                {matching.map((t) => <option key={t.id} value={`tx:${t.id}`}>{formatDate(t.date)} · {t.accountName} · Rp {formatNumber(t.amount)}</option>)}
              </optgroup>
            )}
            <optgroup label="Catat mutasi baru">{accounts.map((a) => <option key={a.id} value={`new:${a.id}`}>{a.name}</option>)}</optgroup>
          </Select>
        </Field>
      )}
      <Field label="Catatan"><Input name="note" defaultValue={trade?.note ?? ""} maxLength={1000} placeholder="Opsional" /></Field>
      {error && <Notice tone="negative">{error}</Notice>}
      {confirming && trade ? (
        <Notice tone="warning" className="space-y-3">
          <p className="font-medium">Hapus catatan ini?</p>
          {manualLinked && <Check checked={alsoTx} onChange={(e) => setAlsoTx(e.target.checked)} label={`Hapus juga mutasinya di ${trade.transaction!.accountName}`} />}
          <div className="flex gap-2"><Button onClick={() => setConfirming(false)}>Tidak jadi</Button><Button variant="danger" disabled={pending} onClick={() => act(() => deleteTrade(trade.id, manualLinked && alsoTx))}>Hapus</Button></div>
        </Notice>
      ) : (
        <Actions pending={pending} onCancel={onClose} left={trade && <Button variant="ghost" className="text-negative" onClick={() => setConfirming(true)}>Hapus</Button>} />
      )}
    </form>
  );
}

type TradeContext = Pick<TradeFormProps, "holdings" | "accounts" | "goldTx" | "today">;

export function TradeButton({ context, holdingId }: { context: TradeContext; holdingId?: string }) {
  return (
    <DialogButton label={<><Plus />Catat beli/jual</>} title="Catat emas" variant="primary">
      {(close) => <TradeForm {...context} holdingId={holdingId} onClose={close} />}
    </DialogButton>
  );
}

export function RecordGoldTxButton({ context, tx }: { context: TradeContext; tx: GoldTx }) {
  return <DialogButton label="Catat beratnya" title="Catat emas">{(close) => <TradeForm {...context} fromTx={tx} onClose={close} />}</DialogButton>;
}

export function TradeList({ trades, context, holdingId }: { trades: TradeRow[]; context: TradeContext; holdingId: string }) {
  const [editing, setEditing] = useState<TradeRow | null>(null);
  const close = () => setEditing(null);
  return (
    <>
      <ul className="divide-y border-t">
        {trades.map((t) => {
          const expected = t.type === "sell" ? t.amount - t.fee : t.amount + t.fee;
          const mismatch = t.transaction && Math.abs(t.transaction.amount) !== expected;
          return (
            <li key={t.id}>
              <button type="button" onClick={() => setEditing(t)} className="flex min-h-14 w-full items-center gap-4 px-4 py-2.5 text-left hover:bg-hover md:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{TRADE_LABEL[t.type]} <span className="money">{formatGram(t.grams)}</span></span>
                  <span className="block truncate text-xs text-muted">{formatDate(t.date)}{t.transaction && ` · ${t.transaction.accountName}`}{t.note && ` · ${t.note}`}</span>
                  {mismatch && <span className="block text-xs text-warning">Berbeda dari mutasi rekening <Money sen={Math.abs(t.transaction!.amount)} /></span>}
                </span>
                <span className="text-right"><Money sen={t.amount} className="block font-medium" /><span className="block text-xs text-muted"><Money sen={perGram(t.amount, t.grams)} />/gram{t.fee > 0 && <> + biaya <Money sen={t.fee} /></>}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
      <Dialog open={editing !== null} onClose={close} title="Ubah catatan emas">
        {editing && <TradeForm key={editing.id} {...context} trade={editing} holdingId={holdingId} onClose={close} />}
      </Dialog>
    </>
  );
}

// --- Harga ---

function PriceForm({ holdings, today, onClose }: { holdings: HoldingSummary[]; today: string; onClose: () => void }) {
  const { error, setError, pending, act } = useAct(onClose);
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const prices: { holdingId: string; pricePerGram: number }[] = [];
      for (const h of holdings) {
        const text = String(f.get(h.id) ?? "").trim();
        if (!text) continue;
        const sen = parseRpInput(text);
        if (!sen) return setError(`Harga ${h.name} tidak valid.`);
        prices.push({ holdingId: h.id, pricePerGram: sen });
      }
      if (!prices.length) return setError("Isi minimal satu harga.");
      act(() => savePrices(String(f.get("date")), prices));
    }}>
      <p className="text-muted">Isi harga <strong className="text-foreground">jual kembali (buyback)</strong> per gram, yaitu uang yang Anda terima jika menjualnya hari ini.</p>
      <Field label="Tanggal"><Input name="date" type="date" defaultValue={today} max={today} required /></Field>
      {holdings.map((h) => (
        <Field key={h.id} label={h.name} hint={h.price && !h.price.estimated ? `Terakhir ${formatRp(h.price.perGram)} per ${formatDate(h.price.date)}` : "Belum pernah diisi"}>
          <MoneyInput name={h.id} placeholder="Kosongkan jika tidak berubah" />
        </Field>
      ))}
      {error && <Notice tone="negative">{error}</Notice>}
      <Actions pending={pending} onCancel={onClose} />
    </form>
  );
}

export function PriceButton({ holdings, today }: { holdings: HoldingSummary[]; today: string }) {
  return <DialogButton label="Perbarui harga" title="Perbarui harga emas">{(close) => <PriceForm holdings={holdings} today={today} onClose={close} />}</DialogButton>;
}

export function PriceList({ holdingId, prices }: { holdingId: string; prices: { date: string; pricePerGram: number }[] }) {
  const { error, pending, act } = useAct(() => {});
  const [all, setAll] = useState(false);
  return (
    <>
      {error && <Notice tone="negative" className="mx-4 mb-3">{error}</Notice>}
      <ul className="divide-y border-t">
        {(all ? prices : prices.slice(0, 10)).map((p) => (
          <li key={p.date} className="flex min-h-12 items-center gap-3 px-4 md:px-5">
            <span className="flex-1 text-muted">{formatDate(p.date)}</span><Money sen={p.pricePerGram} className="font-medium" />
            <Button variant="ghost" className="-mr-3" disabled={pending} aria-label={`Hapus harga ${formatDate(p.date)}`} onClick={() => act(() => deletePrice(holdingId, p.date))}>Hapus</Button>
          </li>
        ))}
      </ul>
      {prices.length > 10 && !all && <div className="border-t p-2 text-center"><Button variant="ghost" onClick={() => setAll(true)}>Tampilkan semua {prices.length}</Button></div>}
    </>
  );
}
