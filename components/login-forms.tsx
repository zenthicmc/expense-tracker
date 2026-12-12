"use client";
import { useActionState } from "react";
import { signIn, signOut, startEnroll, verifyCode } from "@/app/login/actions";
import { Button, Field, Input, Notice } from "./ui";

export function PasswordForm() {
  const [state, action, pending] = useActionState(signIn, { error: null });
  return (
    <form action={action} className="space-y-4">
      <Field label="Email"><Input name="email" type="email" autoComplete="username" required autoFocus /></Field>
      <Field label="Kata sandi"><Input name="password" type="password" autoComplete="current-password" required /></Field>
      {state.error && <Notice tone="negative">{state.error}</Notice>}
      <Button variant="primary" type="submit" disabled={pending} className="w-full">{pending ? "Memeriksa…" : "Masuk"}</Button>
    </form>
  );
}

function CodeField() {
  return (
    <Field label="Kode 6 angka">
      <Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus className="text-center text-lg tracking-[0.3em] tabular-nums md:text-lg" />
    </Field>
  );
}

function SignOutLink() {
  return <form action={signOut}><Button type="submit" variant="ghost" className="w-full">Kembali ke awal</Button></form>;
}

export function VerifyForm() {
  const [state, action, pending] = useActionState(verifyCode, { error: null });
  return (
    <div className="space-y-2">
      <form action={action} className="space-y-4">
        <p className="text-muted">Buka aplikasi autentikator Anda.</p>
        <CodeField />
        {state.error && <Notice tone="negative">{state.error}</Notice>}
        <Button variant="primary" type="submit" disabled={pending} className="w-full">{pending ? "Memeriksa…" : "Lanjut"}</Button>
      </form>
      <SignOutLink />
    </div>
  );
}

export function EnrollForm() {
  const [enroll, begin, starting] = useActionState(startEnroll, { error: null });
  const [state, action, pending] = useActionState(verifyCode, { error: null });
  if (!enroll.factorId) {
    return (
      <div className="space-y-2">
        <form action={begin} className="space-y-4">
          <p>Amankan akun dengan aplikasi autentikator, misalnya Google Authenticator atau 1Password. Ini hanya sekali.</p>
          {enroll.error && <Notice tone="negative">{enroll.error}</Notice>}
          <Button variant="primary" type="submit" disabled={starting} className="w-full">{starting ? "Menyiapkan…" : "Siapkan autentikator"}</Button>
        </form>
        <SignOutLink />
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <p>Pindai kode ini dengan aplikasi autentikator, lalu masukkan angkanya.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- gambar SVG langsung dari Supabase */}
      <img src={enroll.qr} alt="Kode QR autentikator" className="mx-auto size-44 rounded-lg bg-white p-2" />
      <p className="text-center text-xs break-all text-muted">Atau ketik: <span className="font-mono select-all">{enroll.secret}</span></p>
      <input type="hidden" name="factorId" value={enroll.factorId} />
      <CodeField />
      {state.error && <Notice tone="negative">{state.error}</Notice>}
      <Button variant="primary" type="submit" disabled={pending} className="w-full">{pending ? "Memeriksa…" : "Aktifkan"}</Button>
    </form>
  );
}
