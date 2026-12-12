import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccountActions } from "@/components/accounts/account-dialog";
import { Amount } from "@/components/amount";
import { ImportList } from "@/components/import/import-list";
import { Money } from "@/components/money";
import { Page } from "@/components/page";
import { TxList } from "@/components/tx/tx-list";
import { buttonClass, Card, CardTitle, Empty, Notice, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { formatDate, todayJakarta } from "@/lib/dates";
import { getAccounts } from "@/lib/options";
import { isUuid, txUrl } from "@/lib/params";
import { accountChecks } from "@/lib/services/accounts";
import { importGaps, listImports } from "@/lib/services/imports";
import { listTransactions } from "@/lib/services/transactions";
import { ACCOUNT_TYPE_LABEL } from "@/lib/types";

export const metadata = { title: "Rincian rekening" };

export default function AccountPage({ params }: PageProps<"/rekening/[id]">) {
  return (
    <Page title={<Link href="/rekening" className="inline-flex min-h-11 items-center text-base font-medium text-muted hover:text-foreground">‹ Rekening</Link>}>
      <Suspense fallback={<PageSkeleton />}><AccountDetail params={params} /></Suspense>
    </Page>
  );
}

async function AccountDetail({ params }: Pick<PageProps<"/rekening/[id]">, "params">) {
  const { id } = await params;
  const db = await ownerDb();
  const account = (await getAccounts()).find((a) => a.id === id);
  if (!isUuid(id) || !account) notFound();
  const [checks, recent, imports, allGaps] = await Promise.all([accountChecks(db), listTransactions(db, { accountId: id }), listImports(db, id), importGaps(db)]);
  const check = checks.find((c) => c.accountId === id);
  const gaps = allGaps.filter((g) => g.accountId === id);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-start justify-between gap-4 p-4 md:p-5">
        <div>
          <p className="text-muted">{account.name} · {ACCOUNT_TYPE_LABEL[account.type]}{account.last4 && ` ···· ${account.last4}`}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums"><Money sen={account.balance} /></p>
          <p className="mt-1 text-xs text-muted">Saldo awal <Money sen={account.openingBalance} /> per {formatDate(account.openingDate)}</p>
        </div>
        <AccountActions account={account} today={todayJakarta()} />
      </Card>
      {check && (check.difference === 0
        ? <Notice tone="positive">Saldo cocok dengan e-statement per {formatDate(check.date)}.</Notice>
        : <Notice tone="warning">
            <strong>Saldo belum cocok.</strong> Per {formatDate(check.date)}, e-statement menulis <Money sen={check.statement} /> sedangkan aplikasi <Money sen={check.app} /> (selisih <Amount sen={check.difference} />).
            Biasanya ada transaksi yang terlewat, tercatat dua kali, atau saldo awalnya kurang tepat.
          </Notice>)}
      {gaps.length > 0 && (
        <Notice tone="warning">
          <strong>Ada e-statement yang terlewat:</strong> {gaps.map((g) => `${formatDate(g.from)} – ${formatDate(g.to)}`).join(", ")}. <Link href={`/impor?rekening=${id}`} className="text-accent hover:underline">Impor sekarang</Link>
        </Notice>
      )}
      <Card className="overflow-hidden">
        <CardTitle action={<Link href={txUrl({ rekening: id })} className="-my-3 inline-flex min-h-11 items-center text-accent hover:underline">Lihat semua</Link>}>Transaksi terbaru</CardTitle>
        {recent.rows.length ? <TxList rows={recent.rows.slice(0, 15)} />
          : <Empty title="Belum ada transaksi" action={<Link href={`/impor?rekening=${id}`} className={buttonClass("primary")}>Impor e-statement</Link>} />}
      </Card>
      {imports.length > 0 && <Card className="overflow-hidden"><CardTitle>Riwayat impor</CardTitle><ImportList imports={imports} /></Card>}
    </div>
  );
}
