import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AddHoldingButton, PriceButton, RecordGoldTxButton, TradeButton } from "@/components/gold/gold-forms";
import { Profit } from "@/components/gold/profit";
import { Money, Private } from "@/components/money";
import { Page } from "@/components/page";
import { Badge, Card, CardTitle, Empty, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { formatDate } from "@/lib/dates";
import { formatGram, GOLD_FORM_LABEL, perGram } from "@/lib/gold";
import { getFormOptions } from "@/lib/options";
import { listHoldings, unrecordedGoldTx, type HoldingSummary } from "@/lib/services/gold";

export const metadata = { title: "Portofolio" };

export default function PortfolioPage() {
  return <Page title="Portofolio emas"><Suspense fallback={<PageSkeleton />}><Portfolio /></Suspense></Page>;
}

async function Portfolio() {
  const db = await ownerDb();
  const { accounts, today } = await getFormOptions();
  const [holdings, goldTx] = await Promise.all([listHoldings(db, today), unrecordedGoldTx(db)]);
  if (holdings.length === 0) {
    return (
      <Card>
        <Empty title="Catat emas pertama" action={<AddHoldingButton primary />}>
          Tambahkan simpanan emas, misalnya “Antam di rumah” atau “Tabungan emas digital”. Setelah itu catat berat dan harga belinya.
        </Empty>
      </Card>
    );
  }
  const active = holdings.filter((h) => !h.archived);
  const archived = holdings.filter((h) => h.archived);
  const owned = holdings.filter((h) => h.grams > 0);
  const total = (pick: (h: HoldingSummary) => number, list = holdings) => list.reduce((s, h) => s + pick(h), 0);
  const cost = total((h) => h.cost);
  const oldest = owned.flatMap((h) => (h.price ? [h.price.date] : [])).sort()[0];
  const context = { holdings: active, accounts, goldTx, today };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {active.length > 0 && <TradeButton context={context} />}
        {active.length > 0 && <PriceButton holdings={active} today={today} />}
        <AddHoldingButton primary={active.length === 0} />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total emas" note={cost > 0 && total((h) => h.grams) > 0 && <>Rata-rata <Money sen={perGram(cost, total((h) => h.grams))} />/gram</>}><Private>{formatGram(total((h) => h.grams))}</Private></Stat>
        <Stat label="Nilai sekarang" note={oldest && (owned.some((h) => h.price?.estimated) ? "Sebagian memakai harga beli" : `Harga per ${formatDate(oldest)}`)}><Money sen={total((h) => h.value)} /></Stat>
        <Stat label="Untung/rugi saat ini" note={<>Modal <Money sen={cost} /></>}><Profit sen={total((h) => h.unrealized)} base={cost} /></Stat>
        <Stat label="Untung/rugi terjual" note="Dari emas yang sudah dijual"><Profit sen={total((h) => h.realized)} /></Stat>
      </div>

      {goldTx.length > 0 && (
        <Card className="overflow-hidden">
          <CardTitle>Belum dicatat beratnya</CardTitle>
          <ul className="divide-y border-t">
            {goldTx.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5">
                <span className="min-w-0 flex-1 basis-48"><span className="block truncate font-medium">{t.description || (t.amount < 0 ? "Beli emas" : "Jual emas")}</span><span className="block text-xs text-muted">{formatDate(t.date)} · {t.accountName}</span></span>
                <Money sen={t.amount} className="font-medium" />
                {active.length > 0 && <RecordGoldTxButton context={context} tx={t} />}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{active.map((h) => <HoldingCard key={h.id} h={h} />)}</div>
      {archived.length > 0 && (
        <section><h2 className="mb-2 font-semibold">Diarsipkan</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{archived.map((h) => <HoldingCard key={h.id} h={h} />)}</div></section>
      )}
    </div>
  );
}

function Stat({ label, note, children }: { label: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4 md:p-5">
      <p className="text-muted">{label}</p>
      <p className="mt-1 text-base font-semibold tracking-tight tabular-nums sm:text-xl">{children}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

function HoldingCard({ h }: { h: HoldingSummary }) {
  return (
    <Link href={`/portofolio/${h.id}`} className="rounded-xl border bg-card p-4 transition-colors hover:border-muted md:p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0"><span className="block truncate font-medium">{h.name}</span><span className="block truncate text-xs text-muted">{[GOLD_FORM_LABEL[h.form], h.brand, h.location].filter(Boolean).join(" · ")}</span></span>
        {h.grams > 0 && h.price?.estimated && <Badge tone="warning">Isi harga</Badge>}
      </div>
      <p className="mt-4 text-lg font-semibold tabular-nums"><Money sen={h.value} /></p>
      <p className="text-muted"><Private>{formatGram(h.grams)}</Private>{h.price && <> × <Money sen={h.price.perGram} /></>}</p>
      <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        {h.grams > 0 ? <Profit sen={h.unrealized} base={h.cost} className="font-medium" /> : <span className="text-muted">Belum ada emas</span>}
        {h.price && h.grams > 0 && <span className="text-muted">{h.price.estimated ? "Perkiraan dari harga beli" : `Harga ${formatDate(h.price.date)}`}</span>}
      </p>
    </Link>
  );
}
