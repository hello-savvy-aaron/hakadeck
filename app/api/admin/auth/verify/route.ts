import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkCode, checkLink, isAllowed, startSession } from "@/lib/admin/auth";

// Step 2 of email sign-in. POST: the typed code. GET: the link in the email.

const schema = z.object({
  email: z.string().trim().email().max(160),
  code: z.string().trim().min(6).max(12),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter the 6-digit code." }, { status: 400 });
  const { email, code } = parsed.data;
  if (!isAllowed(email) || !(await checkCode(email, code))) {
    return NextResponse.json({ error: "That code didn't work. Check it, or send a new one." }, { status: 401 });
  }
  await startSession(email);
  return NextResponse.json({ ok: true });
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const email = token ? await checkLink(token) : null;
  if (!email) return NextResponse.redirect(new URL("/admin/login?expired=1", req.url));
  await startSession(email);
  return NextResponse.redirect(new URL("/admin", req.url));
}
