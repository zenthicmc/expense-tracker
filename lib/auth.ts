import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isLocalMode, requireEnv } from "./env";
import { createSupabase } from "./supabase/server";

export type SessionState =
  | { step: "password" }
  /** Sudah lolos kata sandi, belum punya autentikator. */
  | { step: "enroll" }
  /** Sudah lolos kata sandi, tinggal kode autentikator. */
  | { step: "verify"; factorId: string }
  | { step: "ready"; email: string };

export const isOwnerEmail = (email: string | undefined) =>
  !!email && email.trim().toLowerCase() === requireEnv("OWNER_EMAIL").trim().toLowerCase();

export const getSessionState = cache(async (): Promise<SessionState> => {
  await cookies();
  await io(); // sesi dan data selalu dibaca saat ada permintaan, tidak pernah saat prerender
  if (isLocalMode()) return { step: "ready", email: "mode lokal" };
  const supabase = await createSupabase();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims || !isOwnerEmail(claims.email)) return { step: "password" };
  if (claims.aal === "aal2") return { step: "ready", email: claims.email! };
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) return { step: "password" };
  const factor = factors.totp[0];
  return factor ? { step: "verify", factorId: factor.id } : { step: "enroll" };
});

/** Wajib dipanggil sebelum menyentuh data apa pun. */
export async function requireOwner(): Promise<{ email: string }> {
  const state = await getSessionState();
  if (state.step !== "ready") redirect("/login");
  return { email: state.email };
}
