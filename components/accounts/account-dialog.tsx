"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { archiveAccount, deleteAccount, saveAccount } from "@/app/actions/accounts";
import { parseRpInput } from "@/lib/money";
import type { AccountSummary } from "@/lib/services/accounts";
import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPES, isDebtType, type AccountType } from "@/lib/types";
import { Dialog } from "../dialog";
import { MoneyInput } from "../money-input";
import { Button, Check, Field, Input, Notice, Select } from "../ui";

function AccountForm({ account, today, onClose }: { account: AccountSummary | null; today: string; onClose: () => void }) {
  const [type, setType] = useState<AccountType>(account?.type ?? "bank");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const debt = isDebtType(type);
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const text = (n: string) => String(f.get(n) ?? "").trim();
      const size = text("balance") ? parseRpInput(text("balance")) : 0;
      if (size === null) return setError("Saldo awal tidak valid.");
      const negative = debt || f.get("overdrawn") === "on";
      start(async () => {
        const r = await saveAccount(account?.id ?? null, {
          name: text("name"), type, institution: text("institution") || null, last4: text("last4") || null,
          openingBalance: negative && size ? -size : size, openingDate: text("date"),
        });
        if (r.ok) onClose();
        else setError(r.error);
      });
    }}>
      <Field label="Nama rekening"><Input name="name" defaultValue={account?.name} placeholder="Contoh: BCA Utama" required maxLength={60} /></Field>
      <Field label="Jenis">
        <Select value={type} onChange={(e) => setType(e.target.value as AccountType)}>
          {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{ACCOUNT_TYPE_LABEL[t]}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Bank/penerbit"><Input name="institution" defaultValue={account?.institution ?? ""} placeholder="Opsional" maxLength={60} /></Field>
        <Field label="4 digit terakhir"><Input name="last4" defaultValue={account?.last4 ?? ""} inputMode="numeric" pattern="\d{4}" maxLength={4} placeholder="Opsional" /></Field>
        <Field label={debt ? "Utang awal" : "Saldo awal"}><MoneyInput name="balance" initial={account ? Math.abs(account.openingBalance) : null} placeholder="0" /></Field>
        <Field label="Per tanggal"><Input name="date" type="date" defaultValue={account?.openingDate ?? today} required /></Field>
      </div>
      <p className="text-xs text-muted">{debt ? "Sisa utang" : "Saldo"} di awal hari tersebut. Jika belum tahu, biarkan kosong; impor e-statement pertama bisa mengisinya.</p>
      {!debt && account && account.openingBalance < 0 && <Check name="overdrawn" defaultChecked label="Saldo awal minus" />}
      {error && <Notice tone="negative">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Batal</Button>
        <Button variant="primary" type="submit" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>
      </div>
    </form>
  );
}

export function AddAccountButton({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}><Plus />Tambah rekening</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Tambah rekening"><AccountForm account={null} today={today} onClose={() => setOpen(false)} /></Dialog>
    </>
  );
}

export function AccountActions({ account, today }: { account: AccountSummary; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setOpen(true)}>Ubah</Button>
        <Button disabled={pending} onClick={() => start(async () => { await archiveAccount(account.id, !account.archived); })}>{account.archived ? "Aktifkan lagi" : "Arsipkan"}</Button>
        {account.transactionCount === 0 && (
          <Button variant="danger" disabled={pending} onClick={() => start(async () => {
            const r = await deleteAccount(account.id);
            if (r.ok) router.push("/rekening");
            else setError(r.error);
          })}>Hapus</Button>
        )}
      </div>
      {error && <Notice tone="negative">{error}</Notice>}
      <Dialog open={open} onClose={() => setOpen(false)} title="Ubah rekening"><AccountForm account={account} today={today} onClose={() => setOpen(false)} /></Dialog>
    </div>
  );
}
