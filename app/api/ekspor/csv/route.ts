import { desc, eq } from "drizzle-orm";
import { accounts, categories, transactions } from "@/db/schema";
import { ownerDb } from "@/lib/action";
import { csvCell } from "@/lib/csv";
import { todayJakarta } from "@/lib/dates";
import { senToDb } from "@/lib/money";
import { splitsOf } from "@/lib/services/splits";
import { KIND_LABEL } from "@/lib/types";

export async function GET() {
  const db = await ownerDb();
  const rows = await db.select({ t: transactions, account: accounts.name, category: categories.name })
    .from(transactions).innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId)).orderBy(desc(transactions.date));
  const splits = await splitsOf(db, rows.map(({ t }) => t.id));
  const lines = [
    "tanggal,rekening,jenis,kategori,nominal,deskripsi,catatan,asal",
    ...rows.map(({ t, account, category }) => [
      t.date, csvCell(account), KIND_LABEL[t.kind], csvCell(splits.get(t.id)?.map((s) => `${s.categoryName} ${senToDb(Math.abs(s.amount))}`).join(" + ") ?? category), csvCell(senToDb(t.amount), { numeric: true }),
      csvCell(t.description), csvCell(t.note), t.source === "import" ? "impor" : "manual",
    ].join(",")),
  ];
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="transaksi-${todayJakarta()}.csv"`,
    },
  });
}
