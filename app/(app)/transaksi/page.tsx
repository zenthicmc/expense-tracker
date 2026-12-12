import Link from "next/link";
import { Suspense } from "react";
import { Money } from "@/components/money";
import { Page } from "@/components/page";
import { TxFiltersForm, type FilterValues } from "@/components/tx/tx-filters";
import { TxList } from "@/components/tx/tx-list";
import { buttonClass, Card, Empty, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { getAccounts } from "@/lib/options";
import { parseTxParams, txUrl } from "@/lib/params";
import { listCategories } from "@/lib/services/categories";
import { getSettings } from "@/lib/services/settings";
import { listTransactions } from "@/lib/services/transactions";

export const metadata = { title: "Transaksi" };

export default function TransactionsPage({ searchParams }: PageProps<"/transaksi">) {
  return (
    <Page title="Transaksi">
      <Suspense fallback={<PageSkeleton />}><Transactions searchParams={searchParams} /></Suspense>
    </Page>
  );
}

async function Transactions({ searchParams }: Pick<PageProps<"/transaksi">, "searchParams">) {
  const params = await searchParams;
  const values: FilterValues = Object.fromEntries(
    ["q", "bulan", "dari", "sampai", "rekening", "kategori", "jenis", "min", "max", "pasangan"]
      .flatMap((k) => (typeof params[k] === "string" && params[k] ? [[k, params[k]]] : [])),
  );
  const db = await ownerDb();
  const { filters, page } = parseTxParams(params, (await getSettings(db)).monthStartDay);
  const [result, accounts, categories] = await Promise.all([listTransactions(db, filters, page), getAccounts(), listCategories(db)]);
  const filterKey = JSON.stringify(values);
  const pageLink = (n: number) => txUrl({ ...values, hal: n > 1 ? n : undefined });

  return (
    <div className="space-y-4">
      <Card><TxFiltersForm key={filterKey} values={values} accounts={accounts} categories={categories} /></Card>
      <Card>
        <div className="flex flex-wrap gap-x-6 gap-y-1 px-4 py-3 md:px-5">
          <span className="font-medium">{result.total.toLocaleString("id-ID")} transaksi</span>
          <span className="text-muted">Pemasukan <Money sen={result.income} className="text-foreground" /></span>
          <span className="text-muted">Pengeluaran <Money sen={result.expense} className="text-foreground" /></span>
        </div>
        {result.rows.length ? <TxList key={`${filterKey}:${result.page}`} rows={result.rows} categories={categories.filter((c) => !c.archived)} /> : (
          <div className="border-t">
            {Object.keys(values).length
              ? <Empty title="Tidak ada yang cocok">Coba ubah atau hapus filternya.</Empty>
              : <Empty title="Belum ada transaksi" action={<Link href="/impor" className={buttonClass("primary")}>Impor e-statement</Link>}>Impor e-statement, atau catat transaksi lewat tombol Tambah.</Empty>}
          </div>
        )}
        {result.pageCount > 1 && (
          <nav aria-label="Halaman" className="flex items-center justify-between border-t px-4 py-3 md:px-5">
            {result.page > 1 ? <Link href={pageLink(result.page - 1)} className={buttonClass()}>Sebelumnya</Link> : <span />}
            <span className="text-muted">Halaman {result.page} dari {result.pageCount}</span>
            {result.page < result.pageCount ? <Link href={pageLink(result.page + 1)} className={buttonClass()}>Berikutnya</Link> : <span />}
          </nav>
        )}
      </Card>
    </div>
  );
}
