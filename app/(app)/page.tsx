import { ChevronRight, CircleAlert } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Amount } from "@/components/amount";
import { Money } from "@/components/money";
import { MonthNav } from "@/components/month-nav";
import { NetWorthChart, WorthDelta } from "@/components/networth-chart";
import { Page } from "@/components/page";
import { TrendChart } from "@/components/trend-chart";
import { TxList } from "@/components/tx/tx-list";
import { buttonClass, Card, CardTitle, Empty, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { formatDate, formatMonth, isValidMonth, periodOf, periodRange, todayJakarta } from "@/lib/dates";
import { getAccounts } from "@/lib/options";
import { txUrl } from "@/lib/params";
import { importGaps } from "@/lib/services/imports";
import { netWorthSeries, type WorthPoint } from "@/lib/services/networth";
import { getSettings } from "@/lib/services/settings";
import { getDashboard, savingsRate, type CategorySpend } from "@/lib/services/reports";
import { listTransactions } from "@/lib/services/transactions";

export const metadata = { title: "Dasbor" };

export default function DashboardPage({ searchParams }: PageProps<"/">) {
  return (
    <Page title="Dasbor">
      <Suspense fallback={<PageSkeleton />}><Dashboard searchParams={searchParams} /></Suspense>
    </Page>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { bulan } = await searchParams;
  const db = await ownerDb();
  if ((await getAccounts()).length === 0) {
    return (
      <Card>
        <Empty title="Mulai dari rekening pertama" action={<Link href="/rekening" className={buttonClass("primary")}>Tambah rekening</Link>}>
          Tambahkan rekening bank, e-wallet, atau uang tunai. Setelah itu impor e-statement untuk mengisi transaksinya.
        </Empty>
      </Card>
    );
  }
  const today = todayJakarta();
  const { monthStartDay } = await getSettings(db);
  const currentMonth = periodOf(today, monthStartDay);
  const month = typeof bulan === "string" && isValidMonth(bulan) && bulan <= currentMonth ? bulan : currentMonth;
  const [d, recent, worth, gaps] = await Promise.all([
    getDashboard(db, month, monthStartDay),
    listTransactions(db, periodRange(month, monthStartDay)),
    netWorthSeries(db, month, monthStartDay, today),
    importGaps(db),
  ]);
  const rate = savingsRate(d.current);
  const prevRate = savingsRate(d.previous);
  const prevName = formatMonth(d.previous.month, "short").split(" ")[0];
  const pct = (n: number) => `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`.replace("-", "−");
  const delta = (now: number, before: number) =>
    before > 0 ? `${now >= before ? "Naik" : "Turun"} ${pct(Math.abs(((now - before) / before) * 100))} dari ${prevName}` : <>{prevName}: <Money sen={before} /></>;

  return (
    <div className="space-y-4">
      <MonthNav month={month} current={currentMonth} path="/" startDay={monthStartDay} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pemasukan" value={<Money sen={d.current.income} />} note={delta(d.current.income, d.previous.income)} href={txUrl({ bulan: month, jenis: "income" })} />
        <Stat label="Pengeluaran" value={<Money sen={d.current.expense} />} note={delta(d.current.expense, d.previous.expense)} href={txUrl({ bulan: month, jenis: "expense" })} />
        <Stat label="Selisih" value={<Money sen={d.current.income - d.current.expense} />} note={<>{prevName}: <Money sen={d.previous.income - d.previous.expense} /></>} href={txUrl({ bulan: month })} />
        <Stat label="Rasio tabungan" value={rate === null ? "–" : pct(rate)} note={`${prevName}: ${prevRate === null ? "–" : pct(prevRate)}`} href={txUrl({ bulan: month })} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-4">
          <NetWorth points={worth} />
          <Card><CardTitle>Tren 12 bulan</CardTitle><TrendChart data={d.trend} selected={month} /></Card>
          <Card className="overflow-hidden">
            <CardTitle action={<Link href={txUrl({ bulan: month })} className="-my-3 inline-flex min-h-11 items-center text-accent hover:underline">Lihat semua</Link>}>Transaksi terbaru</CardTitle>
            {recent.rows.length ? <TxList rows={recent.rows.slice(0, 8)} /> : (
              <Empty title="Belum ada transaksi di bulan ini" action={<Link href="/impor" className={buttonClass("primary")}>Impor e-statement</Link>} />
            )}
          </Card>
        </div>
        <div className="min-w-0 space-y-4">
          <Todo uncategorized={d.uncategorized} unpaired={d.unpaired}>
            {gaps.map((g) => (
              <TodoItem key={`${g.accountId}:${g.from}`} href={`/impor?rekening=${g.accountId}`} title={`E-statement ${g.accountName} terlewat`} detail={`${formatDate(g.from)} – ${formatDate(g.to)} belum diimpor`} />
            ))}
            {d.checks.map((c) => (
              <TodoItem key={c.accountId} href={`/rekening/${c.accountId}`} title={`Saldo ${c.accountName} belum cocok`}
                detail={<>Selisih <Amount sen={c.difference} /> per {formatDate(c.date)}</>} />
            ))}
          </Todo>
          <Card><CardTitle>Pengeluaran per kategori</CardTitle><Spending spending={d.spending} month={month} /></Card>
        </div>
      </div>
    </div>
  );
}

function NetWorth({ points }: { points: WorthPoint[] }) {
  const now = points.at(-1);
  if (!now) return null;
  const before = points.at(-2);
  const parts = [
    { label: "Kas", sen: now.cash, href: "/rekening" },
    { label: "Emas", sen: now.gold, href: "/portofolio" },
    { label: "Utang", sen: now.debt ? -now.debt : 0, href: "/rekening" },
  ];
  return (
    <Card>
      <CardTitle>Kekayaan bersih</CardTitle>
      <div className="space-y-4 px-4 pb-4 md:px-5">
        <div>
          <p className="text-2xl font-semibold tracking-tight md:text-3xl"><Money sen={now.total} /></p>
          <p className="mt-1 text-xs text-muted">Per {formatDate(now.date)}{before && <> · <WorthDelta now={now.total} before={before.total} label={formatDate(before.date)} /></>}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {parts.map((p) => (
            <Link key={p.label} href={p.href} className="flex min-h-11 items-center justify-between gap-3 rounded-lg bg-hover px-3 py-2 hover:text-accent sm:block">
              <span className="text-xs text-muted sm:block">{p.label}</span><Money sen={p.sen} className="font-medium" />
            </Link>
          ))}
        </div>
        {points.length > 1 ? <NetWorthChart points={points} /> : <p className="text-xs text-muted">Grafik muncul setelah ada data lebih dari satu bulan.</p>}
      </div>
    </Card>
  );
}

function Stat({ label, value, note, href }: { label: string; value: ReactNode; note: ReactNode; href: string }) {
  return (
    <Link href={href} className="rounded-xl border bg-card p-4 transition-colors hover:border-muted md:p-5">
      <p className="text-muted">{label}</p>
      <p className="mt-1 text-base font-semibold tracking-tight tabular-nums sm:text-xl md:text-2xl">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </Link>
  );
}

function Todo({ uncategorized, unpaired, children }: { uncategorized: number; unpaired: number; children: ReactNode[][] }) {
  if (!uncategorized && !unpaired && children.every((c) => c.length === 0)) return null;
  return (
    <Card className="overflow-hidden">
      <CardTitle>Perlu tindakan</CardTitle>
      <ul className="divide-y border-t">
        {children}
        {uncategorized > 0 && <TodoItem href={txUrl({ kategori: "none" })} title={`${uncategorized} transaksi belum dikategorikan`} detail="Tetap dihitung di laporan" />}
        {unpaired > 0 && <TodoItem href={txUrl({ pasangan: "belum" })} title={`${unpaired} transfer tanpa pasangan`} detail="Pasangkan dengan transaksi di rekening lain" />}
      </ul>
    </Card>
  );
}

function TodoItem({ href, title, detail }: { href: string; title: string; detail: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-hover md:px-5">
        <CircleAlert className="size-4 shrink-0 text-warning" />
        <span className="min-w-0 flex-1"><span className="block font-medium">{title}</span><span className="block text-xs text-muted">{detail}</span></span>
        <ChevronRight className="size-4 shrink-0 text-muted" />
      </Link>
    </li>
  );
}

function Spending({ spending, month }: { spending: CategorySpend[]; month: string }) {
  if (spending.length === 0) return <p className="px-5 pb-6 text-muted">Belum ada pengeluaran di bulan ini.</p>;
  const max = Math.max(...spending.map((s) => s.total), 1);
  const url = (id: string) => txUrl({ bulan: month, jenis: "expense", kategori: id });
  return (
    <ul className="space-y-1 px-2 pb-4 md:px-3">
      {spending.map((s) => {
        const row = (
          <>
            <span className="flex items-baseline justify-between gap-3"><span className="truncate font-medium">{s.name}</span><Money sen={s.total} /></span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-hover"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(0, (s.total / max) * 100)}%` }} /></span>
          </>
        );
        if (s.children.length === 0) return <li key={s.id}><Link href={url(s.id)} className="block rounded-lg p-2 hover:bg-hover">{row}</Link></li>;
        return (
          <li key={s.id}>
            <details>
              <summary className="block rounded-lg p-2 hover:bg-hover">{row}</summary>
              <ul className="mt-1 mb-2 ml-4 border-l pl-2">
                {s.children.map((c) => <li key={c.id}><Link href={url(c.id)} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 text-muted md:min-h-8 hover:bg-hover hover:text-foreground"><span className="truncate">{c.name}</span><Money sen={c.total} /></Link></li>)}
                <li><Link href={url(s.id)} className="flex min-h-11 items-center rounded-lg px-2 text-accent hover:bg-hover md:min-h-8">Semua transaksi {s.name}</Link></li>
              </ul>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
