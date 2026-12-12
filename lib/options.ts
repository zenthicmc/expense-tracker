import "server-only";
import { cache } from "react";
import { ownerDb } from "./action";
import { todayJakarta } from "./dates";
import { listAccounts, type AccountSummary } from "./services/accounts";
import { activeCategories } from "./services/categories";
import type { FormOptions } from "./types";

/** Dipakai beberapa bagian halaman dalam satu permintaan, jadi cukup dibaca sekali. */
export const getAccounts = cache(async (): Promise<AccountSummary[]> => listAccounts(await ownerDb()));

export const getFormOptions = cache(async (): Promise<FormOptions> => {
  const db = await ownerDb();
  return {
    accounts: (await getAccounts()).filter((a) => !a.archived).map(({ id, name, type, last4 }) => ({ id, name, type, last4 })),
    categories: await activeCategories(db),
    today: todayJakarta(),
  };
});
