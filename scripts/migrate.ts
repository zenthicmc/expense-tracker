/** Menyiapkan tabel dan kategori bawaan di Supabase. Jalankan: npm run db:migrate */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { seed } from "../db/seed";
import type { Db } from "../db/types";

async function main() {
  const url = process.env.DIRECT_URL;
  if (!url) throw new Error("DIRECT_URL belum diisi di .env.local. Lihat README.md.");
  const client = postgres(url, { max: 1, ssl: "require", onnotice: () => {} });
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "db/migrations" });
    const seeded = await seed(db as unknown as Db);
    console.log(seeded ? "Tabel dan kategori bawaan siap." : "Tabel sudah versi terbaru.");
  } finally {
    await client.end();
  }
}

const HINTS: Record<string, string> = {
  EHOSTUNREACH: "Alamat ini hanya lewat IPv6. Pakai alamat Session pooler di DIRECT_URL.",
  ENOTFOUND: "Host tidak ditemukan. Periksa alamat di DIRECT_URL.",
  "28P01": "Kata sandi database salah.",
};

main().catch((error) => {
  // Drizzle membungkus penyebab aslinya di `cause`.
  const cause = error.cause ?? error;
  console.error("Migrasi gagal:", cause.code ?? "", cause.code in HINTS ? HINTS[cause.code] : cause.message);
  process.exit(1);
});
