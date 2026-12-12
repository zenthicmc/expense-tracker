import { Suspense, type ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { Page } from "@/components/page";
import { MonthStartForm } from "@/components/settings/month-start";
import { CategoryManager } from "@/components/settings/categories";
import { RuleManager } from "@/components/settings/rules";
import { ThemeToggle } from "@/components/theme";
import { Button, buttonClass, Card, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { isLocalMode } from "@/lib/env";
import { getFormOptions } from "@/lib/options";
import { listCategories } from "@/lib/services/categories";
import { listRules } from "@/lib/services/rules";
import { getSettings } from "@/lib/services/settings";

export const metadata = { title: "Pengaturan" };

export default function SettingsPage() {
  return (
    <Page title="Pengaturan">
      <div className="space-y-4">
        <Section title="Tampilan"><div className="max-w-md"><ThemeToggle labels /></div></Section>
        <Suspense fallback={<PageSkeleton />}><Settings /></Suspense>
      </div>
    </Page>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <Card className="p-4 md:p-5"><h2 className="mb-4 font-semibold">{title}</h2>{children}</Card>;
}

async function Settings() {
  const owner = await requireOwner();
  const db = await ownerDb();
  const [categories, rules, options, settings] = await Promise.all([listCategories(db), listRules(db), getFormOptions(), getSettings(db)]);
  return (
    <>
      <Section title="Laporan"><MonthStartForm initial={settings.monthStartDay} today={options.today} /></Section>
      <Section title="Kategori"><CategoryManager categories={categories} /></Section>
      <Section title="Aturan otomatis"><RuleManager rules={rules} options={options} /></Section>
      <Section title="Data">
        <p className="mb-3 text-muted">Simpan salinan JSON secara berkala sebagai cadangan.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/api/ekspor/csv" download className={buttonClass()}>Ekspor transaksi (CSV)</a>
          <a href="/api/ekspor/json" download className={buttonClass()}>Ekspor semua data (JSON)</a>
        </div>
      </Section>
      <Section title="Akun">
        {isLocalMode() ? <p className="text-muted">Mode lokal: Supabase belum diatur, jadi tidak ada login dan data disimpan di komputer ini saja.</p> : (
          <form action={signOut} className="flex flex-wrap items-center justify-between gap-3"><p className="text-muted">Masuk sebagai {owner.email}</p><Button type="submit">Keluar</Button></form>
        )}
      </Section>
    </>
  );
}
