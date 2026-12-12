import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HoldingActions, PriceButton, PriceList, TradeButton, TradeList } from "@/components/gold/gold-forms";
import { Profit } from "@/components/gold/profit";
import { Money, Private } from "@/components/money";
import { Page } from "@/components/page";
import { Card, CardTitle, Empty, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { formatDate } from "@/lib/dates";
import { formatGram, GOLD_FORM_LABEL, perGram } from "@/lib/gold";
import { getFormOptions } from "@/lib/options";
import { isUuid } from "@/lib/params";
import { listHoldings, listPrices, listTrades, unrecordedGoldTx } from "@/lib/services/gold";

export const metadata = { title: "Rincian emas" };

export default function HoldingPage({ params }: PageProps<"/portofolio/[id]">) {
  return (
    <Page title={<Link href="/portofolio" className="inline-flex min-h-11 items-center text-base font-medium text-muted hover:text-foreground">‹ Portofolio</Link>}>
      <Suspense fallback={<PageSkeleton />}><HoldingDetail params={params} /></Suspense>
    </Page>
  );
}

async function HoldingDetail({ params }: Pick<PageProps<"/portofolio/[id]">, "params">) {
  const { id } = await params;
  const db = await ownerDb();
  if (!isUuid(id)) notFound();
  const { accounts, today } = await getFormOptions();
  const [holdings, trades, prices, goldTx] = await Promise.all([listHoldings(db, today), listTrades(db, id), listPrices(db, id), unrecordedGoldTx(db)]);
  const h = holdings.find((x) => x.id === id);
  if (!h) notFound();
  const context = { holdings, accounts, goldTx, today };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-start justify-between gap-4 p-4 md:p-5">
        <div>
          <p className="text-muted">{[h.name, GOLD_FORM_LABEL[h.form], h.brand, h.location].filter(Boolean).join(" · ")}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums"><Money sen={h.value} /></p>
          <p className="mt-1"><Private>{formatGram(h.grams)}</Private>{h.grams > 0 && <> · <Profit sen={h.unrealized} base={h.cost} className="font-medium" /></>}</p>
        </div>
        <HoldingActions holding={h} />
      </Card>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border bg-card p-4 md:grid-cols-4 md:p-5">
        <div><dt className="text-xs text-muted">Harga rata-rata</dt><dd className="font-medium">{h.grams > 0 ? <><Money sen={perGram(h.cost, h.grams)} />/gram</> : "–"}</dd></div>
        <div><dt className="text-xs text-muted">Modal</dt><dd className="font-medium"><Money sen={h.cost} /></dd></div>
        <div><dt className="text-xs text-muted">Harga buyback</dt><dd className="font-medium">{h.price ? <><Money sen={h.price.perGram} />/gram</> : "–"}</dd><dd className="text-xs text-muted">{h.price && (h.price.estimated ? "Perkiraan dari harga beli" : formatDate(h.price.date))}</dd></div>
        <div><dt className="text-xs text-muted">Untung/rugi terjual</dt><dd className="font-medium"><Profit sen={h.realized} /></dd></div>
      </dl>
      <Card className="overflow-hidden">
        <CardTitle action={<TradeButton context={context} holdingId={id} />}>Transaksi emas</CardTitle>
        {trades.length ? <TradeList trades={trades} context={context} holdingId={id} /> : <Empty title="Belum ada transaksi">Catat pembelian, atau posisi awal untuk emas yang sudah dimiliki.</Empty>}
      </Card>
      <Card className="overflow-hidden">
        <CardTitle action={<PriceButton holdings={[h]} today={today} />}>Riwayat harga buyback</CardTitle>
        {prices.length ? <PriceList holdingId={id} prices={prices} /> : <p className="px-5 pb-5 text-muted">Belum ada harga. Selama kosong, nilainya dihitung dari harga beli terakhir.</p>}
      </Card>
    </div>
  );
}
