"use server";
import { run } from "@/lib/action";
import * as s from "@/lib/services/imports";
import { zCommit, zId, zPreview } from "@/lib/validate";

export async function previewImport(input: {
  accountId: string; fileHash: string; statement: { rows: { date: string; description: string; amount: number }[]; opening: number | null; periodStart: string };
}) {
  return run(async (db) => {
    const { accountId, fileHash, statement } = zPreview.parse(input);
    return s.previewImport(db, accountId, fileHash, statement);
  }, { revalidate: false });
}
export async function commitImport(input: s.CommitInput) {
  return run((db) => s.commitImport(db, zCommit.parse(input)));
}
export async function undoImport(id: string) {
  return run((db) => s.undoImport(db, zId.parse(id)));
}
