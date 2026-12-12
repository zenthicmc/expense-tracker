import { and, count, desc, eq, gte, isNotNull, isNull, lte, max, sql } from "drizzle-orm";
import { accounts, importBatches, transactions } from "@/db/schema";
import type { Db } from "@/db/types";
import { UserError } from "@/lib/errors";
import { toSen } from "@/lib/money";
import type { AccountType } from "@/lib/types";

export type AccountSummary = {
  id: string; name: string; type: AccountType; institution: string | null; last4: string | null;
  openingBalance: number; openingDate: string; archived: boolean;
  balance: number; lastDate: string | null; transactionCount: number;
};

export type AccountInput = {
  name: string; type: AccountType; institution: string | null; last4: string | null;
  openingBalance: number; openingDate: string;
};

/** Saldo = saldo awal + mutasi sejak tanggal saldo awal. Mutasi sebelumnya sudah termasuk di saldo awal. */
export async function listAccounts(db: Db): Promise<AccountSummary[]> {
  const rows = await db
    .select({
      account: accounts,
      balance: sql<string>`${accounts.openingBalance} + coalesce(sum(${transactions.amount}) filter (where ${transactions.date} >= ${accounts.openingDate}), 0)`,
      lastDate: max(transactions.date),
      transactionCount: count(transactions.id),
    })
    .from(accounts)
    .leftJoin(transactions, eq(transactions.accountId, accounts.id))
    .groupBy(accounts.id)
    .orderBy(accounts.createdAt);
  return rows.map(({ account: a, balance, lastDate, transactionCount }) => ({
    id: a.id, name: a.name, type: a.type, institution: a.institution, last4: a.last4,
    openingBalance: a.openingBalance, openingDate: a.openingDate, archived: a.archivedAt !== null,
    balance: toSen(balance), lastDate, transactionCount,
  }));
}

export async function balanceAt(db: Db, accountId: string, date: string): Promise<number> {
  const [account] = await db.select().from(accounts).where(eq(accounts.id, accountId));
  if (!account) throw new UserError("Rekening tidak ditemukan.");
  const [row] = await db.select({ total: sql<string>`coalesce(sum(${transactions.amount}), 0)` }).from(transactions)
    .where(and(eq(transactions.accountId, accountId), gte(transactions.date, account.openingDate), lte(transactions.date, date)));
  return account.openingBalance + toSen(row.total);
}

export type AccountCheck = { accountId: string; accountName: string; date: string; statement: number; app: number; difference: number };

/** Membandingkan saldo aplikasi dengan saldo akhir e-statement terakhir tiap rekening. */
export async function accountChecks(db: Db): Promise<AccountCheck[]> {
  const latest = await db
    .selectDistinctOn([importBatches.accountId], {
      accountId: importBatches.accountId, accountName: accounts.name, date: importBatches.periodEnd, statement: importBatches.closingBalance,
    })
    .from(importBatches)
    .innerJoin(accounts, eq(accounts.id, importBatches.accountId))
    .where(and(isNotNull(importBatches.closingBalance), isNull(accounts.archivedAt), gte(importBatches.periodEnd, accounts.openingDate)))
    .orderBy(importBatches.accountId, desc(importBatches.periodEnd), desc(importBatches.createdAt));
  const checks: AccountCheck[] = [];
  for (const l of latest) {
    const app = await balanceAt(db, l.accountId, l.date);
    checks.push({ accountId: l.accountId, accountName: l.accountName, date: l.date, statement: l.statement!, app, difference: l.statement! - app });
  }
  return checks;
}

export async function createAccount(db: Db, input: AccountInput): Promise<string> {
  const [row] = await db.insert(accounts).values(input).returning({ id: accounts.id });
  return row.id;
}

export async function updateAccount(db: Db, id: string, input: AccountInput): Promise<void> {
  const rows = await db.update(accounts).set(input).where(eq(accounts.id, id)).returning({ id: accounts.id });
  if (!rows.length) throw new UserError("Rekening tidak ditemukan.");
}

export async function setAccountArchived(db: Db, id: string, archived: boolean): Promise<void> {
  await db.update(accounts).set({ archivedAt: archived ? new Date() : null }).where(eq(accounts.id, id));
}

export async function deleteAccount(db: Db, id: string): Promise<void> {
  const [tx] = await db.select({ n: count() }).from(transactions).where(eq(transactions.accountId, id));
  const [batch] = await db.select({ n: count() }).from(importBatches).where(eq(importBatches.accountId, id));
  if (tx.n || batch.n) throw new UserError("Rekening yang sudah punya transaksi atau impor hanya bisa diarsipkan.");
  await db.delete(accounts).where(eq(accounts.id, id));
}
