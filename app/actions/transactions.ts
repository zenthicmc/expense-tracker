"use server";
import { run } from "@/lib/action";
import * as s from "@/lib/services/transactions";
import { setSplits, type SplitInput } from "@/lib/services/splits";
import { zClassification, zId, zIds, zSplits, zTxInput } from "@/lib/validate";

export async function createTransaction(input: s.TxInput) {
  return run((db) => s.createTransaction(db, zTxInput.parse(input)));
}
export async function updateTransaction(id: string, input: s.TxInput) {
  return run((db) => s.updateManual(db, zId.parse(id), zTxInput.parse(input)));
}
export async function classifyTransactions(ids: string[], c: s.Classification, note?: string | null) {
  return run((db) => s.classify(db, zIds.parse(ids), zClassification.parse(c), note === undefined ? undefined : note?.trim().slice(0, 1000) || null));
}
export async function deleteTransactions(ids: string[]) {
  return run((db) => s.deleteTransactions(db, zIds.parse(ids)));
}
export async function getPairOptions(id: string) {
  return run((db) => s.pairOptions(db, zId.parse(id)), { revalidate: false });
}
export async function pairTransactions(a: string, b: string) {
  return run((db) => s.pairTransactions(db, zId.parse(a), zId.parse(b)));
}
export async function unpairTransaction(id: string) {
  return run((db) => s.unpairTransaction(db, zId.parse(id)));
}
export async function saveSplits(id: string, parts: SplitInput[]) {
  return run((db) => setSplits(db, zId.parse(id), zSplits.parse(parts)));
}
