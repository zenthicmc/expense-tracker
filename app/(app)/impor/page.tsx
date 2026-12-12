import Link from "next/link";
import { Suspense } from "react";
import { ImportList } from "@/components/import/import-list";
import { ImportWizard } from "@/components/import/wizard";
import { Page } from "@/components/page";
import { buttonClass, Card, CardTitle, Empty, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { getFormOptions } from "@/lib/options";
import { getTemplates, listImports } from "@/lib/services/imports";

export const metadata = { title: "Impor" };

export default function ImportPage({ searchParams }: PageProps<"/impor">) {
  return <Page title="Impor e-statement"><Suspense fallback={<PageSkeleton />}><Import searchParams={searchParams} /></Suspense></Page>;
}

async function Import({ searchParams }: Pick<PageProps<"/impor">, "searchParams">) {
  const { rekening } = await searchParams;
  const db = await ownerDb();
  const options = await getFormOptions();
  if (options.accounts.length === 0) {
    return <Card><Empty title="Tambah rekening dulu" action={<Link href="/rekening" className={buttonClass("primary")}>Ke halaman Rekening</Link>}>E-statement perlu tahu transaksinya masuk ke rekening mana.</Empty></Card>;
  }
  const [templates, imports] = [await getTemplates(db), await listImports(db)];
  const initial = options.accounts.find((a) => a.id === rekening)?.id ?? null;
  return (
    <div className="space-y-4">
      <Card className="p-4 md:p-5"><ImportWizard options={options} templates={templates} initialAccount={initial} /></Card>
      {imports.length > 0 && <Card className="overflow-hidden"><CardTitle>Riwayat impor</CardTitle><ImportList imports={imports} /></Card>}
    </div>
  );
}
