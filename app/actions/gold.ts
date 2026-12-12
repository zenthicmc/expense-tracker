"use server";
import { run } from "@/lib/action";
import * as s from "@/lib/services/gold";
import { zDate, zHolding, zId, zPrices, zTrade } from "@/lib/validate";

export async function saveHolding(id: string | null, input: s.HoldingInput) {
  return run((db) => s.saveHolding(db, id && zId.parse(id), zHolding.parse(input)));
}
export async function archiveHolding(id: string, archived: boolean) {
  return run((db) => s.setHoldingArchived(db, zId.parse(id), archived === true));
}
export async function deleteHolding(id: string) {
  return run((db) => s.deleteHolding(db, zId.parse(id)));
}
export async function saveTrade(id: string | null, input: s.TradeInput) {
  return run((db) => s.saveTrade(db, id && zId.parse(id), zTrade.parse(input)));
}
export async function deleteTrade(id: string, withTransaction: boolean) {
  return run((db) => s.deleteTrade(db, zId.parse(id), withTransaction === true));
}
export async function savePrices(date: string, prices: { holdingId: string; pricePerGram: number }[]) {
  return run((db) => s.savePrices(db, zDate.parse(date), zPrices.parse(prices)));
}
export async function deletePrice(holdingId: string, date: string) {
  return run((db) => s.deletePrice(db, zId.parse(holdingId), zDate.parse(date)));
}
