import { randomUUID } from "node:crypto";
import { and, count, desc, eq, getTableColumns, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { accounts, importBatches, importChanges, importTemplates, transactions } from "@/db/schema";
import { findGaps, type Gap } from "@/lib/import/gaps";
import { isSplit } from "./transactions";
import type { Db } from "@/db/types";
import { addDays, diffDays } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { mentionsOwnAccount } from "@/lib/import/own-account";
import { classifyRows, findPairs, MATCH_WINDOW_DAYS, type RowMatch } from "@/lib/import/classify";
import type { Mapping } from "@/lib/import/table";
import { reconcile, type Statement } from "@/lib/import/types";
import { firstMatch } from "@/lib/rules";
import { normalizeDescription } from "@/lib/text";
import { listRules } from "./rules";

export type RelatedTx = { id: string; date: string; amount: number; description: string; note: string | null; accountName: string };

export type PreviewRow = {
  match: RowMatch;
  kind: "income" | "expense" | "transfer";
  categoryId: string | null;
  byRule: boolean;
  pairCandidates: string[];
  pairSuggested: string | null;
};

export type ImportPreview = {
  rows: PreviewRow[];
  /** Transaksi lama yang dirujuk baris-baris di atas. */
  related: Record<string, RelatedTx>;
  /** Berkas yang persis sama pernah diimpor. */
  sameFile: boolean;
  /** Rekening belum punya transaksi, atau e-statement lebih tua dari tanggal saldo awal. */
  suggestOpening: "new_account" | "older_statement" | null;
};

export async function previewImport(
  db: Db, accountId: string, fileHash: string, statement: Pick<Statement, "rows" | "opening" | "periodStart">,
): Promise<ImportPreview> {
  const [account] = await db.select().from(accounts).where(eq(accounts.id, accountId));
  if (!account) throw new UserError("Rekening tidak ditemukan.");
  const dates = statement.rows.map((r) => r.date).sort();
  const window = dates.length
    ? and(gte(transactions.date, addDays(dates[0], -MATCH_WINDOW_DAYS)), lte(transactions.date, addDays(dates[dates.length - 1], MATCH_WINDOW_DAYS)))
    : undefined;
  const nearby = await db.select({
    id: transactions.id, date: transactions.date, amount: transactions.amount, description: transactions.description,
    normDescription: transactions.normDescription, note: transactions.note, source: transactions.source, kind: transactions.kind,
    gold: transactions.gold, split: sql<boolean>`${isSplit}`, transferGroupId: transactions.transferGroupId, accountId: transactions.accountId, accountName: accounts.name,
  }).from(transactions).innerJoin(accounts, eq(accounts.id, transactions.accountId)).where(window);

  const matches = classifyRows(statement.rows, nearby.filter((t) => t.accountId === accountId && t.kind !== "adjustment"));
  const others = nearby.filter((t) => t.accountId !== accountId && !t.transferGroupId && !t.gold && !t.split && t.kind !== "adjustment");
  const openRows = statement.rows.map((r, i) => ({ r, i })).filter(({ i }) => matches[i].status === "new" || matches[i].status === "similar");
  const pairs = findPairs(openRows.map(({ r }) => r), others);
  const pairByRow = new Map(openRows.map(({ i }, n) => [i, pairs[n]]));
  const rules = await listRules(db);
  const otherLast4 = (await db.select({ id: accounts.id, last4: accounts.last4 }).from(accounts))
    .flatMap((a) => (a.id !== accountId && a.last4 && a.last4 !== account.last4 ? [a.last4] : []));

  const rows = statement.rows.map((row, i): PreviewRow => {
    const pair = pairByRow.get(i);
    const rule = firstMatch(rules, { accountId, description: row.description, amount: row.amount });
    const base = { match: matches[i], pairCandidates: pair?.candidates ?? [], pairSuggested: pair?.suggested ?? null };
    if (pair?.suggested) return { ...base, kind: "transfer", categoryId: null, byRule: false };
    if (rule) return { ...base, kind: rule.setKind, categoryId: rule.categoryId, byRule: true };
    if (mentionsOwnAccount(row.description, otherLast4)) return { ...base, kind: "transfer", categoryId: null, byRule: false };
    // Uang masuk ke kartu kredit hampir selalu pembayaran tagihan atau pengembalian dana.
    if (account.type === "credit_card" && row.amount > 0) {
      const payment = /PEMBAYARAN|PAYMENT/.test(normalizeDescription(row.description));
      return { ...base, kind: payment ? "transfer" : "expense", categoryId: null, byRule: false };
    }
    return { ...base, kind: row.amount > 0 ? "income" : "expense", categoryId: null, byRule: false };
  });

  const usedIds = new Set(rows.flatMap((r) => [...r.pairCandidates, ...(r.match.status === "new" ? [] : [r.match.matchId])]));
  const related: Record<string, RelatedTx> = {};
  for (const t of nearby) {
    if (usedIds.has(t.id)) related[t.id] = { id: t.id, date: t.date, amount: t.amount, description: t.description, note: t.note, accountName: t.accountName };
  }
  const [sameFile] = await db.select({ n: count() }).from(importBatches)
    .where(and(eq(importBatches.accountId, accountId), eq(importBatches.fileHash, fileHash)));
  const [existing] = await db.select({ n: count() }).from(transactions).where(eq(transactions.accountId, accountId));
  return {
    rows, related, sameFile: sameFile.n > 0,
    suggestOpening: statement.opening === null ? null
      : existing.n === 0 ? "new_account"
      : statement.periodStart < account.openingDate ? "older_statement" : null,
  };
}

export type CommitRow = {
  date: string; description: string; amount: number;
  action: "insert" | "skip" | "merge";
  mergeId: string | null;
  kind: "income" | "expense" | "transfer";
  categoryId: string | null;
  categorySource: "manual" | "rule" | null;
  pairId: string | null;
  gold: boolean;
};

export type CommitInput = {
  /** Dibuat di browser, sehingga klik ganda tidak menyimpan dua kali. */
  batchId: string;
  accountId: string; fileName: string; fileHash: string; source: Statement["source"];
  opening: number | null; closing: number | null; periodStart: string; periodEnd: string;
  useStatementOpening: boolean; confirmMismatch: boolean;
  mapping: Mapping | null;
  rows: CommitRow[];
};

export async function commitImport(db: Db, input: CommitInput): Promise<{ inserted: number; merged: number; skipped: number }> {
  const check = reconcile(input);
  if (check.status === "belum_cocok" && !input.confirmMismatch) throw new UserError("Saldo e-statement belum cocok.");
  const ids = input.rows.flatMap((r) => [r.mergeId, r.pairId]).filter((x): x is string => x !== null);
  if (new Set(ids).size !== ids.length) throw new UserError("Satu transaksi lama dipilih untuk lebih dari satu baris.");

  return db.transaction(async (tx) => {
    const [account] = await tx.select().from(accounts).where(eq(accounts.id, input.accountId)).for("update");
    if (!account) throw new UserError("Rekening tidak ditemukan.");
    const [done] = await tx.select({ id: importBatches.id }).from(importBatches).where(eq(importBatches.id, input.batchId));
    if (done) throw new UserError("Impor ini sudah tersimpan.");

    const olds = new Map(
      (ids.length ? await tx.select({ ...getTableColumns(transactions), split: sql<boolean>`${isSplit}` }).from(transactions).where(inArray(transactions.id, ids)) : []).map((t) => [t.id, t]),
    );
    const counts = { inserted: 0, merged: 0, skipped: 0 };
    for (const r of input.rows) counts[r.action === "insert" ? "inserted" : r.action === "merge" ? "merged" : "skipped"]++;
    const changeOpening = input.useStatementOpening && input.opening !== null;

    await tx.insert(importBatches).values({
      id: input.batchId, accountId: input.accountId, fileName: input.fileName, fileHash: input.fileHash, source: input.source,
      periodStart: input.periodStart, periodEnd: input.periodEnd, openingBalance: input.opening, closingBalance: input.closing,
      status: check.status, difference: check.difference,
      insertedCount: counts.inserted, mergedCount: counts.merged, skippedCount: counts.skipped,
      prevOpening: changeOpening ? { balance: account.openingBalance, date: account.openingDate } : null,
    });
    if (changeOpening) {
      await tx.update(accounts).set({ openingBalance: input.opening!, openingDate: input.periodStart }).where(eq(accounts.id, input.accountId));
    }

    const startedAt = Date.now();
    const inserts: (typeof transactions.$inferInsert)[] = [];
    for (const row of input.rows) {
      if (row.action === "skip") continue;

      if (row.action === "merge") {
        const old = row.mergeId ? olds.get(row.mergeId) : undefined;
        if (!old || old.accountId !== input.accountId || old.source !== "manual" || old.amount !== row.amount
          || Math.abs(diffDays(old.date, row.date)) > MATCH_WINDOW_DAYS) {
          throw new UserError(`Baris ${row.date} tidak bisa digabung dengan catatan manual itu.`);
        }
        // Tanggal & deskripsi ikut bank, kategori & catatan manual dipertahankan.
        await tx.update(transactions).set({
          date: row.date, description: row.description, normDescription: normalizeDescription(row.description),
          note: old.note ?? (old.description || null), source: "import", importBatchId: input.batchId,
        }).where(eq(transactions.id, old.id));
        await tx.insert(importChanges).values({
          batchId: input.batchId, transactionId: old.id, type: "merge",
          prev: { date: old.date, description: old.description, normDescription: old.normDescription, note: old.note, source: old.source, importBatchId: old.importBatchId },
        });
        continue;
      }

      if (row.kind === "income" && row.amount < 0) throw new UserError(`Baris ${row.date}: uang keluar tidak bisa dijadikan pemasukan.`);
      let transferGroupId: string | null = null;
      if (row.pairId) {
        const old = olds.get(row.pairId);
        if (row.kind !== "transfer" || row.gold || !old || old.accountId === input.accountId || old.amount !== -row.amount || old.transferGroupId || old.gold || old.split
          || old.kind === "adjustment" || Math.abs(diffDays(old.date, row.date)) > MATCH_WINDOW_DAYS) {
          throw new UserError(`Baris ${row.date} tidak bisa dipasangkan sebagai transfer.`);
        }
        transferGroupId = randomUUID();
        await tx.update(transactions)
          .set({ kind: "transfer", gold: false, categoryId: null, categorySource: "manual", transferGroupId })
          .where(eq(transactions.id, old.id));
        await tx.insert(importChanges).values({
          batchId: input.batchId, transactionId: old.id, type: "pair",
          prev: { kind: old.kind, gold: old.gold, categoryId: old.categoryId, categorySource: old.categorySource, groupId: transferGroupId },
        });
      }
      const isTransfer = row.kind === "transfer";
      inserts.push({
        accountId: input.accountId, date: row.date, amount: row.amount, kind: row.kind,
        categoryId: isTransfer ? null : row.categoryId,
        categorySource: isTransfer || row.categoryId ? row.categorySource : null,
        description: row.description, normDescription: normalizeDescription(row.description),
        // Selisih 1 milidetik menjaga urutan e-statement di tanggal yang sama.
        createdAt: new Date(startedAt + inserts.length),
        source: "import", importBatchId: input.batchId, transferGroupId, gold: isTransfer && row.gold && !row.pairId,
      });
    }
    for (let i = 0; i < inserts.length; i += 500) await tx.insert(transactions).values(inserts.slice(i, i + 500));

    if (input.mapping) {
      await tx.insert(importTemplates).values({ accountId: input.accountId, mapping: input.mapping })
        .onConflictDoUpdate({ target: importTemplates.accountId, set: { mapping: input.mapping } });
    }
    return counts;
  });
}

/** Mengembalikan data ke keadaan sebelum impor. */
export async function undoImport(db: Db, batchId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [batch] = await tx.select().from(importBatches).where(eq(importBatches.id, batchId));
    if (!batch) throw new UserError("Impor tidak ditemukan.");
    const changes = await tx.select().from(importChanges).where(eq(importChanges.batchId, batchId));

    for (const change of changes) {
      if (change.type === "pair") {
        const { groupId, ...prev } = change.prev as { groupId: string };
        // Hanya dipulihkan bila pasangannya masih yang dibuat impor ini.
        await tx.update(transactions).set({ ...prev, transferGroupId: null })
          .where(and(eq(transactions.id, change.transactionId), eq(transactions.transferGroupId, groupId)));
      } else {
        await tx.update(transactions).set(change.prev)
          .where(and(eq(transactions.id, change.transactionId), eq(transactions.importBatchId, batchId)));
      }
    }

    const doomed = await tx.select({ id: transactions.id, group: transactions.transferGroupId }).from(transactions)
      .where(eq(transactions.importBatchId, batchId));
    const groups = doomed.flatMap((t) => (t.group ? [t.group] : []));
    // Pasangan yang dibuat sesudah impor tetap ada, hanya kehilangan pasangannya.
    if (groups.length) await tx.update(transactions).set({ transferGroupId: null }).where(inArray(transactions.transferGroupId, groups));
    await tx.delete(transactions).where(eq(transactions.importBatchId, batchId));

    if (batch.prevOpening) {
      await tx.update(accounts)
        .set({ openingBalance: batch.prevOpening.balance, openingDate: batch.prevOpening.date })
        .where(and(eq(accounts.id, batch.accountId), eq(accounts.openingDate, batch.periodStart), eq(accounts.openingBalance, batch.openingBalance!)));
    }
    await tx.delete(importBatches).where(eq(importBatches.id, batchId));
  });
}

export async function listImports(db: Db, accountId?: string) {
  return db.select({ batch: importBatches, accountName: accounts.name }).from(importBatches)
    .innerJoin(accounts, eq(accounts.id, importBatches.accountId))
    .where(accountId ? eq(importBatches.accountId, accountId) : undefined)
    .orderBy(desc(importBatches.createdAt));
}

export type AccountGap = Gap & { accountId: string; accountName: string };

/** Periode e-statement yang terlewat di antara impor-impor tiap rekening. */
export async function importGaps(db: Db): Promise<AccountGap[]> {
  const rows = await db.select({
    accountId: importBatches.accountId, accountName: accounts.name, source: importBatches.source, start: importBatches.periodStart, end: importBatches.periodEnd,
  }).from(importBatches).innerJoin(accounts, eq(accounts.id, importBatches.accountId)).where(isNull(accounts.archivedAt));
  return [...new Set(rows.map((r) => r.accountId))].flatMap((accountId) => {
    const own = rows.filter((r) => r.accountId === accountId);
    return findGaps(own.map((r) => ({ start: r.start, end: r.end, exact: r.source !== "table" })))
      .map((gap) => ({ ...gap, accountId, accountName: own[0].accountName }));
  });
}

export async function getImport(db: Db, id: string) {
  const [row] = await db.select({ batch: importBatches, accountName: accounts.name }).from(importBatches)
    .innerJoin(accounts, eq(accounts.id, importBatches.accountId)).where(eq(importBatches.id, id));
  return row ?? null;
}

export async function getTemplates(db: Db): Promise<Record<string, Mapping>> {
  const rows = await db.select().from(importTemplates);
  return Object.fromEntries(rows.map((r) => [r.accountId, r.mapping]));
}
