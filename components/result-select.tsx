"use client";
import type { ComponentProps } from "react";
import type { CategoryKind, CategoryOption } from "@/lib/types";
import { Select } from "./ui";

export type ResultKind = "income" | "expense" | "transfer" | "gold";
export type ResultValue = { kind: ResultKind; categoryId: string | null };

const encode = (v: ResultValue) => `${v.kind}:${v.categoryId ?? ""}`;
export function decodeResult(text: string): ResultValue {
  const [kind, id] = text.split(":");
  return { kind: kind as ResultKind, categoryId: id || null };
}

/** Induk diikuti anak-anaknya. */
export function orderedCategories(categories: CategoryOption[], kind: CategoryKind) {
  const list = categories.filter((c) => c.kind === kind);
  return list.filter((c) => !c.parentId || !list.some((p) => p.id === c.parentId))
    .flatMap((parent) => [{ ...parent, depth: 0 }, ...list.filter((c) => c.parentId === parent.id).map((c) => ({ ...c, depth: 1 }))]);
}

export function CategorySelect({ categories, kind, ...props }: ComponentProps<"select"> & { categories: CategoryOption[]; kind: CategoryKind }) {
  return (
    <Select {...props}>
      <option value="">Belum dikategorikan</option>
      {orderedCategories(categories, kind).map((c) => <option key={c.id} value={c.id}>{c.depth ? ` ${c.name}` : c.name}</option>)}
    </Select>
  );
}

/** Satu pilihan untuk menentukan jenis sekaligus kategori transaksi. */
export function ResultSelect({ categories, value, onResult, direction = null, gold = true, uncategorized = true, placeholder, ...props }: Omit<ComponentProps<"select">, "value" | "onChange"> & {
  categories: CategoryOption[]; value: ResultValue | null; onResult: (v: ResultValue) => void;
  /** Arah uang; pemasukan disembunyikan untuk uang keluar. */
  direction?: "in" | "out" | null; gold?: boolean; uncategorized?: boolean; placeholder?: string;
}) {
  const group = (kind: CategoryKind, label: string) => (
    <optgroup label={label}>
      {uncategorized && <option value={`${kind}:`}>{kind === "income" ? "Pemasukan" : direction === "in" ? "Pengembalian dana" : "Pengeluaran"}, belum dikategorikan</option>}
      {orderedCategories(categories, kind).map((c) => <option key={c.id} value={`${kind}:${c.id}`}>{c.depth ? ` ${c.name}` : c.name}</option>)}
    </optgroup>
  );
  const expense = group("expense", direction === "in" ? "Pengembalian dana (mengurangi pengeluaran)" : "Pengeluaran");
  return (
    <Select value={value ? encode(value) : ""} onChange={(e) => onResult(decodeResult(e.target.value))} {...props}>
      {placeholder && <option value="" disabled>{placeholder}</option>}
      {direction !== "in" && expense}
      {direction !== "out" && group("income", "Pemasukan")}
      {direction === "in" && expense}
      <optgroup label="Bukan pemasukan/pengeluaran">
        <option value="transfer:">Transfer antar rekening sendiri</option>
        {gold && <option value="gold:">{direction === "in" ? "Jual emas" : direction === "out" ? "Beli emas" : "Beli/jual emas"}</option>}
      </optgroup>
    </Select>
  );
}
