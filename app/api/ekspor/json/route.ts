import * as schema from "@/db/schema";
import { ownerDb } from "@/lib/action";
import { todayJakarta } from "@/lib/dates";

/** Semua data. Nominal dalam sen (Rp 1 = 100), berat emas dalam 0,0001 gram. */
export async function GET() {
  const db = await ownerDb();
  const data = {
    versi: 2, diekspor: new Date().toISOString(), satuanNominal: "sen", satuanEmas: "0,0001 gram",
    accounts: await db.select().from(schema.accounts),
    categories: await db.select().from(schema.categories),
    categoryRules: await db.select().from(schema.categoryRules),
    transactions: await db.select().from(schema.transactions),
    importBatches: await db.select().from(schema.importBatches),
    importChanges: await db.select().from(schema.importChanges),
    transactionSplits: await db.select().from(schema.transactionSplits),
    goldHoldings: await db.select().from(schema.goldHoldings),
    goldTrades: await db.select().from(schema.goldTrades),
    goldPrices: await db.select().from(schema.goldPrices),
    appSettings: await db.select().from(schema.appSettings),
    importTemplates: await db.select().from(schema.importTemplates),
  };
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json", "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="cadangan-keuangan-${todayJakarta()}.json"`,
    },
  });
}
