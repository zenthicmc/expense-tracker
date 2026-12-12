"use server";
import { run } from "@/lib/action";
import * as s from "@/lib/services/accounts";
import { zAccount, zId } from "@/lib/validate";

export async function saveAccount(id: string | null, input: s.AccountInput) {
  return run(async (db) => {
    const data = zAccount.parse(input);
    if (id) await s.updateAccount(db, zId.parse(id), data);
    else await s.createAccount(db, data);
  });
}
export async function archiveAccount(id: string, archived: boolean) {
  return run((db) => s.setAccountArchived(db, zId.parse(id), archived === true));
}
export async function deleteAccount(id: string) {
  return run((db) => s.deleteAccount(db, zId.parse(id)));
}
