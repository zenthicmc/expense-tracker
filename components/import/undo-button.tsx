"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { undoImport } from "@/app/actions/imports";
import { Dialog } from "../dialog";
import { Button, Notice } from "../ui";

export function UndoImportButton({ id, inserted, merged }: { id: string; inserted: number; merged: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>Batalkan impor</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Batalkan impor ini?">
        <div className="space-y-4">
          <p>{inserted} transaksi akan dihapus{merged > 0 && ` dan ${merged} catatan manual dikembalikan seperti semula`}. Anda bisa mengimpor berkasnya lagi nanti.</p>
          {error && <Notice tone="negative">{error}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Tidak jadi</Button>
            <Button variant="danger" disabled={pending} onClick={() => start(async () => {
              const r = await undoImport(id);
              if (r.ok) router.replace("/impor");
              else setError(r.error);
            })}>{pending ? "Membatalkan…" : "Batalkan impor"}</Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
