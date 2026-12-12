"use client";
import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { txUrl } from "@/lib/params";
import { KIND_LABEL, KINDS, type AccountOption, type CategoryOption } from "@/lib/types";
import { orderedCategories } from "../result-select";
import { Button, buttonClass, Field, Input, Select } from "../ui";

export type FilterValues = Partial<Record<"q" | "bulan" | "dari" | "sampai" | "rekening" | "kategori" | "jenis" | "min" | "max" | "pasangan", string>>;

export function TxFiltersForm({ values, accounts, categories }: { values: FilterValues; accounts: AccountOption[]; categories: CategoryOption[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const extra = values.dari || values.sampai || values.min || values.max || values.pasangan;
  const any = Object.values(values).some(Boolean);

  function submit(form: HTMLFormElement) {
    const f = new FormData(form);
    const next = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v).trim()]));
    start(() => router.push(txUrl(next)));
  }

  return (
    <form role="search" className="space-y-3 p-4 md:p-5" aria-busy={pending}
      onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}
      onChange={(e) => { if (e.target instanceof HTMLSelectElement) submit(e.currentTarget); }}>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr_auto]">
        <Input name="q" type="search" defaultValue={values.q} placeholder="Cari deskripsi atau catatan" aria-label="Cari" className="col-span-2 lg:col-span-1" />
        <Input name="bulan" type="month" defaultValue={values.bulan} aria-label="Bulan" onBlur={(e) => { if ((values.bulan ?? "") !== e.target.value && e.target.form) submit(e.target.form); }} />
        <Select name="rekening" defaultValue={values.rekening ?? ""} aria-label="Rekening">
          <option value="">Semua rekening</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        <Select name="kategori" defaultValue={values.kategori ?? ""} aria-label="Kategori">
          <option value="">Semua kategori</option><option value="none">Belum dikategorikan</option>
          <optgroup label="Pengeluaran">{orderedCategories(categories, "expense").map((c) => <option key={c.id} value={c.id}>{c.depth ? ` ${c.name}` : c.name}</option>)}</optgroup>
          <optgroup label="Pemasukan">{orderedCategories(categories, "income").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
        </Select>
        <Select name="jenis" defaultValue={values.jenis ?? ""} aria-label="Jenis">
          <option value="">Semua jenis</option>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </Select>
        <Button type="submit" className="col-span-2 lg:col-span-1">Cari</Button>
      </div>
      <details open={!!extra}>
        <summary className="inline-flex min-h-11 items-center md:min-h-9 gap-2 text-muted hover:text-foreground"><SlidersHorizontal className="size-4" />Filter lain</summary>
        <div className="grid grid-cols-2 gap-3 pt-2 lg:grid-cols-5">
          <Field label="Dari tanggal"><Input name="dari" type="date" defaultValue={values.dari} /></Field>
          <Field label="Sampai tanggal"><Input name="sampai" type="date" defaultValue={values.sampai} /></Field>
          <Field label="Nominal minimal"><Input name="min" inputMode="numeric" defaultValue={values.min} placeholder="100.000" /></Field>
          <Field label="Nominal maksimal"><Input name="max" inputMode="numeric" defaultValue={values.max} placeholder="500.000" /></Field>
          <Field label="Transfer"><Select name="pasangan" defaultValue={values.pasangan ?? ""}><option value="">Semua</option><option value="belum">Tanpa pasangan</option></Select></Field>
        </div>
      </details>
      {any && <Link href="/transaksi" className={buttonClass("ghost", "-ml-3.5")}>Hapus semua filter</Link>}
    </form>
  );
}
