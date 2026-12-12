import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Amount } from "@/components/amount";
import { ReconcileBadge } from "@/components/import/import-list";
import { UndoImportButton } from "@/components/import/undo-button";
import { Money } from "@/components/money";
import { Page } from "@/components/page";
import { TxList } from "@/components/tx/tx-list";
import { Card, CardTitle, Empty, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { formatDate } from "@/lib/dates";
import { isUuid, txUrl } from "@/lib/params";
import { getImport } from "@/lib/services/imports";
import { listTransactions, PAGE_SIZE } from "@/lib/services/transactions";

export const metadata = { title: "Rincian impor" };

export default function ImportDetailPage({ params }: PageProps<"/impor/[id]">) {
  return (
    <Page title={<Link href="/impor" className="inline-flex min-h-11 items-center text-base font-medium text-muted hover:text-foreground">‹ Impor</Link>}>
      <Suspense fallback={<PageSkeleton />}><ImportDetail params={params} /></Suspense>
    </Page>
  );
}

async function ImportDetail({ params }: Pick<PageProps<"/impor/[id]">, "params">) {
  const { id } = await params;
  const db = await ownerDb();
  const found = isUuid(id) ? await getImport(db, id) : null;
  if (!found) notFound();
  const { batch, accountName } = found;
  const list = await listTransactions(db, { batchId: id });
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-start justify-between gap-4 p-4 md:p-5">
        <div className="space-y-1.5">
          <p className="text-lg font-semibold">{accountName}, {formatDate(batch.periodStart)} – {formatDate(batch.periodEnd)}</p>
          <p className="text-muted">{batch.insertedCount} transaksi ditambah, {batch.mergedCount} digabung, {batch.skippedCount} dilewati</p>
          {batch.openingBalance !== null && batch.closingBalance !== null && (
            <p className="text-muted">Saldo <Money sen={batch.openingBalance} /> → <Money sen={batch.closingBalance} />{batch.difference ? <> (selisih <Amount sen={batch.difference} />)</> : null}</p>
          )}
          <ReconcileBadge status={batch.status} />
        </div>
        <UndoImportButton id={id} inserted={batch.insertedCount} merged={batch.mergedCount} />
      </Card>
      <Card className="overflow-hidden">
        <CardTitle action={list.total > PAGE_SIZE && <Link href={txUrl({ rekening: batch.accountId, dari: batch.periodStart, sampai: batch.periodEnd })} className="-my-3 inline-flex min-h-11 items-center text-accent hover:underline">Lihat semua {list.total}</Link>}>Transaksi dari impor ini</CardTitle>
        {list.rows.length ? <TxList rows={list.rows} /> : <Empty title="Tidak ada transaksi baru dari berkas ini" />}
      </Card>
    </div>
  );
}
