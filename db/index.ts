import "server-only";
import { isLocalMode, requireEnv } from "@/lib/env";
import * as schema from "./schema";
import type { Db } from "./types";

// Disimpan di globalThis agar tidak membuka koneksi baru setiap kode dimuat ulang saat pengembangan.
const store = globalThis as unknown as { __dbClient?: Promise<Db> };

async function connect(): Promise<Db> {
  if (isLocalMode()) {
    const [{ PGlite }, { drizzle }, { migrate }, { seed }, { mkdirSync }] = await Promise.all([
      import("@electric-sql/pglite"), import("drizzle-orm/pglite"), import("drizzle-orm/pglite/migrator"),
      import("./seed"), import("node:fs"),
    ]);
    mkdirSync(".data", { recursive: true });
    const db = drizzle(new PGlite(".data/pglite"), { schema });
    await migrate(db, { migrationsFolder: "db/migrations" });
    await seed(db as unknown as Db);
    return db as unknown as Db;
  }
  const [{ default: postgres }, { drizzle }] = await Promise.all([import("postgres"), import("drizzle-orm/postgres-js")]);
  const client = postgres(requireEnv("DATABASE_URL"), {
    // Transaction pooler Supabase tidak mendukung prepared statement...
    prepare: false,
    // ...dan macet bila beberapa query dikirim sekaligus di satu koneksi (pipelining).
    max_pipeline: 1,
    max: 5,
    ssl: "require",
  });
  return drizzle(client, { schema }) as unknown as Db;
}

export function getDb(): Promise<Db> {
  store.__dbClient ??= connect().catch((error) => {
    store.__dbClient = undefined;
    throw error;
  });
  return store.__dbClient;
}
