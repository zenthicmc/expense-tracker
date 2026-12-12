import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/** Sama untuk Supabase (postgres-js), database lokal, dan uji (PGlite). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
