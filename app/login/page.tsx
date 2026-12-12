import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EnrollForm, PasswordForm, VerifyForm } from "@/components/login-forms";
import { Card, Skeleton } from "@/components/ui";
import { getSessionState } from "@/lib/auth";

export const metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-center text-2xl font-semibold tracking-tight">Keuangan</h1>
        <Card className="p-6"><Suspense fallback={<Skeleton className="h-52" />}><LoginStep /></Suspense></Card>
      </div>
    </main>
  );
}

async function LoginStep() {
  const state = await getSessionState();
  if (state.step === "ready") redirect("/");
  if (state.step === "enroll") return <EnrollForm />;
  if (state.step === "verify") return <VerifyForm />;
  return <PasswordForm />;
}
