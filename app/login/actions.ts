"use server";
import { and, count, eq, gte, lt } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { loginAttempts } from "@/db/schema";
import { getSessionState, isOwnerEmail } from "@/lib/auth";
import { createSupabase } from "@/lib/supabase/server";

export type LoginState = { error: string | null };
export type EnrollState = { error: string | null; factorId?: string; qr?: string; secret?: string };

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

async function clientIp() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

async function tooManyAttempts(ip: string): Promise<boolean> {
  const db = await getDb();
  const since = new Date(Date.now() - WINDOW_MS);
  await db.delete(loginAttempts).where(lt(loginAttempts.at, since));
  const [row] = await db.select({ n: count() }).from(loginAttempts).where(and(eq(loginAttempts.ip, ip), gte(loginAttempts.at, since)));
  return row.n >= MAX_ATTEMPTS;
}

async function recordFailure(ip: string) {
  await (await getDb()).insert(loginAttempts).values({ ip });
}

const LOCKED = { error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." };

export async function signIn(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const ip = await clientIp();
  if (await tooManyAttempts(ip)) return LOCKED;

  const wrong = { error: "Email atau kata sandi salah." };
  if (!isOwnerEmail(email)) {
    await recordFailure(ip);
    return wrong;
  }
  const supabase = await createSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status && error.status >= 500) return { error: "Server login sedang bermasalah. Coba lagi." };
    await recordFailure(ip);
    return wrong;
  }
  redirect("/login");
}

export async function startEnroll(): Promise<EnrollState> {
  if ((await getSessionState()).step !== "enroll") redirect("/login");
  const supabase = await createSupabase();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Autentikator" });
  if (error) return { error: "Autentikator gagal disiapkan. Coba lagi." };
  return { error: null, factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyCode(_: LoginState, form: FormData): Promise<LoginState> {
  const state = await getSessionState();
  if (state.step !== "verify" && state.step !== "enroll") redirect("/login");
  const ip = await clientIp();
  if (await tooManyAttempts(ip)) return LOCKED;
  const factorId = state.step === "verify" ? state.factorId : String(form.get("factorId") ?? "");
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  const supabase = await createSupabase();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    await recordFailure(ip);
    return { error: "Kode salah atau sudah kedaluwarsa." };
  }
  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabase();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
