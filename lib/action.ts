import "server-only";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { getDb } from "@/db";
import type { Db } from "@/db/types";
import { requireOwner } from "./auth";
import { UserError } from "./errors";
import type { Result } from "./types";

/** Pesan error database bisa memuat isi transaksi, jadi hanya jenis dan kodenya yang dicatat. */
function logSafely(error: unknown) {
  const cause = error instanceof Error ? (error.cause as { code?: string } | undefined) : undefined;
  console.error("Aksi gagal:", error instanceof Error ? error.name : typeof error, cause?.code ?? "");
}

/** Membungkus semua aksi: cek pemilik, jalankan, dan ubah kegagalan menjadi pesan. */
export async function run<T>(fn: (db: Db) => Promise<T>, { revalidate = true } = {}): Promise<Result<T>> {
  await requireOwner();
  try {
    const data = await fn(await getDb());
    if (revalidate) revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error instanceof ZodError) return { ok: false, error: error.issues[0]?.message ?? "Isian tidak valid." };
    logSafely(error);
    return { ok: false, error: "Terjadi kesalahan. Coba lagi." };
  }
}

/** Untuk membaca data di halaman. */
export async function ownerDb(): Promise<Db> {
  await requireOwner();
  return getDb();
}
