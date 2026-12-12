import { z } from "zod";
import { isValidDate } from "./dates";
import { GOLD_FORMS, TRADE_TYPES } from "./gold";
import { ACCOUNT_TYPES } from "./types";

/** Semua masukan dari browser diperiksa ulang di server. */
export const zId = z.uuid("Data tidak valid.");
export const zDate = z.string().refine(isValidDate, "Tanggal tidak valid.");
const zSen = z.number().int().refine(Number.isSafeInteger, "Nominal tidak valid.");
const zPositive = zSen.refine((n) => n > 0, "Nominal harus lebih dari nol.");
const zNonZero = zSen.refine((n) => n !== 0, "Nominal tidak boleh nol.");
const zText = z.string().trim().max(300, "Teks terlalu panjang.");
const zNote = z.string().trim().max(1000, "Catatan terlalu panjang.").nullable().transform((v) => v || null);

export const zAccount = z.object({
  name: z.string().trim().min(1, "Nama rekening wajib diisi.").max(60),
  type: z.enum(ACCOUNT_TYPES),
  institution: z.string().trim().max(60).nullable().transform((v) => v || null),
  last4: z.string().trim().regex(/^\d{4}$/, "Isi tepat 4 digit terakhir.").nullable().or(z.literal("").transform(() => null)),
  openingBalance: zSen,
  openingDate: zDate,
});

const txBase = { accountId: zId, date: zDate, description: zText, note: zNote };
export const zTxInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.enum(["income", "expense"]), ...txBase, amount: zPositive, categoryId: zId.nullable(), refund: z.boolean() }),
  z.object({ kind: z.literal("transfer"), ...txBase, toAccountId: zId, amount: zPositive }),
  z.object({ kind: z.literal("gold"), ...txBase, side: z.enum(["buy", "sell"]), amount: zPositive }),
  z.object({ kind: z.literal("adjustment"), ...txBase, amount: zNonZero }),
]);

export const zIds = z.array(zId).min(1, "Pilih minimal satu transaksi.").max(500);
export const zClassification = z.object({ kind: z.enum(["income", "expense", "transfer", "gold"]), categoryId: zId.nullable() });

export const zCategory = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi.").max(60), kind: z.enum(["income", "expense"]), parentId: zId.nullable(),
});

export const zRule = z.object({
  pattern: z.string().trim().min(2, "Kata kunci minimal 2 huruf.").max(100),
  accountId: zId.nullable(), direction: z.enum(["in", "out"]).nullable(),
  minAmount: zPositive.nullable(), maxAmount: zPositive.nullable(),
  setKind: z.enum(["income", "expense", "transfer"]), categoryId: zId.nullable(),
});

const zColumn = z.number().int().min(0).max(200);
const zMapping = z.object({
  headerRow: z.number().int().min(0).max(500), date: zColumn, description: z.array(zColumn).max(10),
  mode: z.enum(["signed", "marker", "split"]),
  amount: zColumn.nullable(), marker: zColumn.nullable(), debit: zColumn.nullable(), credit: zColumn.nullable(), balance: zColumn.nullable(),
  dateFormat: z.enum(["dmy", "mdy", "ymd"]), year: z.number().int().min(2000).max(2100).nullable(), invert: z.boolean(),
});

const zRow = { date: zDate, description: z.string().max(1000), amount: zNonZero };
const zHash = z.string().regex(/^[0-9a-f]{64}$/);
export const zPreview = z.object({
  accountId: zId, fileHash: zHash,
  statement: z.object({ rows: z.array(z.object(zRow)).max(5000, "Maksimal 5.000 transaksi sekali impor."), opening: zSen.nullable(), periodStart: zDate }),
});

export const zCommit = z.object({
  batchId: zId, accountId: zId, fileName: z.string().max(200), fileHash: zHash, source: z.enum(["bca-pdf", "mandiri-excel", "table"]),
  opening: zSen.nullable(), closing: zSen.nullable(), periodStart: zDate, periodEnd: zDate,
  useStatementOpening: z.boolean(), confirmMismatch: z.boolean(), mapping: zMapping.nullable(),
  rows: z.array(z.object({
    ...zRow, action: z.enum(["insert", "skip", "merge"]), mergeId: zId.nullable(),
    kind: z.enum(["income", "expense", "transfer"]), categoryId: zId.nullable(), categorySource: z.enum(["manual", "rule"]).nullable(),
    pairId: zId.nullable(), gold: z.boolean(),
  })).max(5000, "Maksimal 5.000 transaksi sekali impor."),
});

export const zSplits = z.array(z.object({ categoryId: zId, amount: zPositive })).max(20, "Maksimal 20 bagian.");

export const zSettings = z.object({ monthStartDay: z.number().int().min(1).max(28) });

const zOptionalText = z.string().trim().max(60, "Teks terlalu panjang.").nullable().transform((v) => v || null);
export const zHolding = z.object({
  name: z.string().trim().min(1, "Nama simpanan wajib diisi.").max(60), form: z.enum(GOLD_FORMS), brand: zOptionalText, location: zOptionalText,
});
const zNotNegative = zSen.refine((n) => n >= 0, "Nominal tidak boleh minus.");
export const zTrade = z.object({
  holdingId: zId, type: z.enum(TRADE_TYPES), date: zDate,
  grams: z.number().int().positive("Isi beratnya.").max(1e11, "Berat terlalu besar."), amount: zPositive, fee: zNotNegative, note: zNote,
  cash: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("none") }),
    z.object({ mode: z.literal("existing"), transactionId: zId }),
    z.object({ mode: z.literal("new"), accountId: zId }),
  ]),
});
export const zPrices = z.array(z.object({ holdingId: zId, pricePerGram: zPositive })).min(1, "Isi minimal satu harga.").max(100);
