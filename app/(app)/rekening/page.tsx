import { Banknote, CreditCard, HandCoins, Landmark, Smartphone } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AddAccountButton } from "@/components/accounts/account-dialog";
import { Money } from "@/components/money";
import { Page } from "@/components/page";
import { Badge, Card, Empty, PageSkeleton } from "@/components/ui";
import { ownerDb } from "@/lib/action";
import { formatDate, todayJakarta } from "@/lib/dates";
import { getAccounts } from "@/lib/options";
import { accountChecks, type AccountSummary } from "@/lib/services/accounts";
import { ACCOUNT_TYPE_LABEL, isDebtType } from "@/lib/types";

export const metadata = { title: "Rekening" };
const ICON = { bank: Landmark, ewallet: Smartphone, cash: Banknote, credit_card: CreditCard, loan: HandCoins };

export default function AccountsPage() {
  return <Page title="Rekening"><Suspense fallback={<PageSkeleton />}><Accounts /></Suspense></Page>;
}

async function Accounts() {
  const db = await ownerDb();
  const accounts = await getAccounts();
  const today = todayJakarta();
  if (accounts.length === 0) {
    return <Card><Empty title="Belum ada rekening" action={<AddAccountButton today={today} />}>Mulai dari rekening yang paling sering dipakai.</Empty></Card>;
  }
  const mismatched = new Set((await accountChecks(db)).filter((c) => c.difference !== 0).map((c) => c.accountId));
  const active = accounts.filter((a) => !a.archived);
  const cash = active.filter((a) => !isDebtType(a.type));
  const debts = active.filter((a) => isDebtType(a.type));
  const archived = accounts.filter((a) => a.archived);
  const sum = (list: AccountSummary[]) => list.reduce((s, a) => s + a.balance, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <div><dt className="text-muted">Total saldo</dt><dd className="text-xl font-semibold tabular-nums"><Money sen={sum(cash)} /></dd></div>
          {debts.length > 0 && <div><dt className="text-muted">Total utang</dt><dd className="text-xl font-semibold tabular-nums"><Money sen={Math.max(0, -sum(debts))} /></dd></div>}
        </dl>
        <AddAccountButton today={today} />
      </div>
      <Group title="Saldo" accounts={cash} mismatched={mismatched} />
      <Group title="Utang" accounts={debts} mismatched={mismatched} />
      <Group title="Diarsipkan" accounts={archived} mismatched={mismatched} />
    </div>
  );
}

function Group({ title, accounts, mismatched }: { title: string; accounts: AccountSummary[]; mismatched: Set<string> }) {
  if (accounts.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {accounts.map((a) => {
          const Icon = ICON[a.type];
          return (
            <Link key={a.id} href={`/rekening/${a.id}`} className="rounded-xl border bg-card p-4 transition-colors hover:border-muted md:p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-hover"><Icon className="size-4" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.name}</span>
                  <span className="block truncate text-xs text-muted">{a.institution ?? ACCOUNT_TYPE_LABEL[a.type]}{a.last4 && ` ···· ${a.last4}`}</span></span>
                {mismatched.has(a.id) && <Badge tone="warning">Belum cocok</Badge>}
              </div>
              <p className="mt-4 text-lg font-semibold tabular-nums"><Money sen={a.balance} /></p>
              <p className="text-xs text-muted">{a.lastDate ? `Transaksi terakhir ${formatDate(a.lastDate)}` : "Belum ada transaksi"}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
