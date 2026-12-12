"use server";
import { run } from "@/lib/action";
import * as c from "@/lib/services/categories";
import * as r from "@/lib/services/rules";
import { zCategory, zId, zRule } from "@/lib/validate";

export async function createCategory(input: { name: string; kind: "income" | "expense"; parentId: string | null }) {
  return run((db) => c.createCategory(db, zCategory.parse(input)));
}
export async function renameCategory(id: string, name: string) {
  return run((db) => c.renameCategory(db, zId.parse(id), zCategory.shape.name.parse(name)));
}
export async function archiveCategory(id: string, archived: boolean) {
  return run((db) => c.setCategoryArchived(db, zId.parse(id), archived === true));
}
export async function mergeCategory(from: string, to: string) {
  return run((db) => c.mergeCategory(db, zId.parse(from), zId.parse(to)));
}
export async function previewRule(input: r.RuleInput, ruleId: string | null) {
  return run((db) => r.affectedByRule(db, zRule.parse(input), ruleId && zId.parse(ruleId)), { revalidate: false });
}
export async function saveRule(input: r.RuleInput, ruleId: string | null, applyToOld: boolean) {
  return run((db) => r.saveRule(db, zRule.parse(input), ruleId && zId.parse(ruleId), applyToOld === true));
}
export async function deleteRule(id: string) {
  return run((db) => r.deleteRule(db, zId.parse(id)));
}
export async function moveRule(id: string, direction: "up" | "down") {
  return run((db) => r.moveRule(db, zId.parse(id), direction === "up" ? "up" : "down"));
}
