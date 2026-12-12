"use server";
import { run } from "@/lib/action";
import { saveSettings as save, type Settings } from "@/lib/services/settings";
import { zSettings } from "@/lib/validate";

export async function saveSettings(input: Settings) {
  return run((db) => save(db, zSettings.parse(input)));
}
