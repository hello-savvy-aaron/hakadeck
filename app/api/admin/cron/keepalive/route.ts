import { NextResponse } from "next/server";
import { db } from "@/lib/admin/db";

// Daily Vercel Cron (vercel.json). Supabase's free tier pauses a project after
// about a week without activity, and a quiet week of leads is normal for a
// deck builder. One tiny query a day keeps it awake. It also clears out
// expired sign-in codes, sessions and Face ID challenges.
//
// Vercel sends `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const sql = db();
  if (!sql) return NextResponse.json({ error: "DATABASE_URL is not set" }, { status: 500 });
  await sql`delete from admin_codes where expires_at < now() - interval '1 day'`;
  await sql`delete from admin_sessions where expires_at < now()`;
  await sql`delete from admin_challenges where expires_at < now()`;
  const [{ leads }] = await sql<{ leads: number }[]>`select count(*)::int as leads from leads`;
  return NextResponse.json({ ok: true, leads });
}
