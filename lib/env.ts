import "server-only";

/**
 * Mode lokal: hanya di `next dev` dan hanya bila Supabase sama sekali belum diatur.
 * Data disimpan di .data/ dan login dilewati. Tidak pernah aktif di hasil build produksi.
 */
export function isLocalMode(): boolean {
  return process.env.NODE_ENV === "development" && !process.env.DATABASE_URL && !process.env.SUPABASE_URL;
}

export function requireEnv(name: "DATABASE_URL" | "SUPABASE_URL" | "SUPABASE_PUBLISHABLE_KEY" | "OWNER_EMAIL"): string {
  const value = process.env[name];
  if (!value) throw new Error(`Environment variable ${name} belum diisi. Lihat README.md.`);
  return value;
}
