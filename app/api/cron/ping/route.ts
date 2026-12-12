import { getDb } from "@/db";
import { accounts } from "@/db/schema";

/** Dipanggil Vercel Cron tiap hari agar proyek Supabase gratis tidak dijeda. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response(null, { status: 401 });
  await (await getDb()).select({ id: accounts.id }).from(accounts).limit(1);
  return Response.json({ ok: true });
}
