import { eq } from "drizzle-orm";
import { appSettings } from "@/db/schema";
import type { Db } from "@/db/types";

export type Settings = { monthStartDay: number };
const KEY = "umum";

export async function getSettings(db: Db): Promise<Settings> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, KEY));
  const day = (row?.value as Partial<Settings> | undefined)?.monthStartDay;
  return { monthStartDay: typeof day === "number" && Number.isInteger(day) && day >= 1 && day <= 28 ? day : 1 };
}

export async function saveSettings(db: Db, settings: Settings): Promise<void> {
  await db.insert(appSettings).values({ key: KEY, value: settings }).onConflictDoUpdate({ target: appSettings.key, set: { value: settings } });
}
