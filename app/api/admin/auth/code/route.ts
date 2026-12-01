import { NextResponse } from "next/server";
import { z } from "zod";
import { isAllowed, issueCode, normalizeEmail, sendCodeEmail } from "@/lib/admin/auth";

// Step 1 of email sign-in: send a 6-digit code. Answers the same whether or
// not the email is allowed, so the page never says who can sign in.

const HITS = new Map<string, { count: number; first: number }>();
function rateLimit(ip: string): boolean {
  const now = Date.now();
  const b = HITS.get(ip);
  if (!b || now - b.first > 10 * 60_000) {
    HITS.set(ip, { count: 1, first: now });
    return true;
  }
  return ++b.count <= 5;
}

const schema = z.object({ email: z.string().trim().email().max(160) });

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (!rateLimit(ip)) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter your email." }, { status: 400 });
  const email = normalizeEmail(parsed.data.email);
  if (isAllowed(email)) {
    const { code, link } = await issueCode(email);
    await sendCodeEmail(email, code, link);
  }
  return NextResponse.json({ ok: true });
}
