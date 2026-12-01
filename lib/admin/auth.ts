import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { mustDb } from "@/lib/admin/db";

// Sign-in for Pete's admin (docs/ADMIN-PLAN.md, v1 decisions):
// email → 6-digit code (or the link in the same email) → 90-day session →
// offered Face ID, after which the email step is rarely needed again.

export const SESSION_COOKIE = "haka_admin";
export const SESSION_DAYS = 90;
const CODE_MINUTES = 10;
const MAX_TRIES = 5;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Who may sign in: ADMIN_EMAILS, comma-separated (Pete + Aaron). */
export function allowedEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const normalizeEmail = (e: string) => e.trim().toLowerCase();
export const isAllowed = (email: string) => allowedEmails().includes(normalizeEmail(email));

/** A fresh code + link token for an allowed email. The caller emails them. */
export async function issueCode(email: string): Promise<{ code: string; link: string }> {
  const sql = mustDb();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const link = randomBytes(24).toString("base64url");
  const e = normalizeEmail(email);
  // One live code per email: asking again retires the older one.
  await sql`update admin_codes set used = true where email = ${e} and not used`;
  await sql`
    insert into admin_codes (email, code_hash, link_hash, expires_at)
    values (${e}, ${sha256(code)}, ${sha256(link)}, now() + ${CODE_MINUTES + " minutes"}::interval)`;
  return { code, link };
}

/** Check a typed code. True signs the email in (once). */
export async function checkCode(email: string, code: string): Promise<boolean> {
  const sql = mustDb();
  const e = normalizeEmail(email);
  const [row] = await sql<{ id: number; code_hash: string; attempts: number }[]>`
    select id, code_hash, attempts from admin_codes
    where email = ${e} and not used and expires_at > now()
    order by id desc limit 1`;
  if (!row || row.attempts >= MAX_TRIES) return false;
  const a = Buffer.from(row.code_hash);
  const b = Buffer.from(sha256(code.replace(/\D/g, "")));
  const ok = a.length === b.length && timingSafeEqual(a, b);
  if (ok) await sql`update admin_codes set used = true where id = ${row.id}`;
  else await sql`update admin_codes set attempts = attempts + 1 where id = ${row.id}`;
  return ok;
}

/** Check the link from the email. Returns the email it signs in, or null. */
export async function checkLink(token: string): Promise<string | null> {
  const sql = mustDb();
  const [row] = await sql<{ email: string }[]>`
    update admin_codes set used = true
    where link_hash = ${sha256(token)} and not used and expires_at > now()
    returning email`;
  return row && isAllowed(row.email) ? row.email : null;
}

/** Start a 90-day session and set its cookie. Route handlers only. */
export async function startSession(email: string): Promise<void> {
  const sql = mustDb();
  const token = randomBytes(32).toString("base64url");
  await sql`
    insert into admin_sessions (token_hash, email, expires_at)
    values (${sha256(token)}, ${normalizeEmail(email)}, now() + ${SESSION_DAYS + " days"}::interval)`;
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  };
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await mustDb()`delete from admin_sessions where token_hash = ${sha256(token)}`;
  jar.delete(SESSION_COOKIE);
}

/**
 * The signed-in admin's email, or null. Every visit pushes the session's end
 * back to 90 days out (at most once a day); proxy.ts refreshes the cookie.
 */
export async function currentAdmin(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const sql = mustDb();
  const [row] = await sql<{ email: string; expires_at: Date }[]>`
    select email, expires_at from admin_sessions
    where token_hash = ${sha256(token)} and expires_at > now()`;
  if (!row || !isAllowed(row.email)) return null;
  if (row.expires_at.getTime() < Date.now() + (SESSION_DAYS - 1) * 86_400_000) {
    await sql`
      update admin_sessions set expires_at = now() + ${SESSION_DAYS + " days"}::interval
      where token_hash = ${sha256(token)}`;
  }
  return row.email;
}

/** For admin pages: the admin's email, or off to the sign-in page. */
export async function requireAdmin(): Promise<string> {
  const email = await currentAdmin();
  if (!email) redirect("/admin/login");
  return email;
}

/** The origin and WebAuthn RP ID this request came in on. */
export async function siteOrigin(): Promise<{ origin: string; rpID: string }> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost").split(",")[0].trim();
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() ?? (host.startsWith("localhost") ? "http" : "https");
  const hostname = host.replace(/:\d+$/, "");
  // One passkey works on both hakadecks.com and www.hakadecks.com.
  const rpID = hostname.endsWith("hakadecks.com") ? "hakadecks.com" : hostname;
  return { origin: `${proto}://${host}`, rpID };
}

/** Email the code + link. Without RESEND_API_KEY (local dev) it's logged instead. */
export async function sendCodeEmail(email: string, code: string, link: string): Promise<void> {
  const { origin } = await siteOrigin();
  const url = `${origin}/api/admin/auth/verify?t=${encodeURIComponent(link)}`;
  const text = [
    `Your Haka admin code: ${code}`,
    "",
    `Or tap to sign in: ${url}`,
    "",
    `It works once, for ${CODE_MINUTES} minutes. If you didn't ask for it, ignore this email.`,
  ].join("\n");
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.log(`[admin] RESEND_API_KEY unset — sign-in for ${email}:\n${text}`);
    return;
  }
  const FROM = process.env.RESEND_FROM?.trim() || "Haka Decks <onboarding@resend.dev>";
  const { Resend } = await import("resend");
  const result = await new Resend(apiKey).emails.send({
    from: FROM,
    to: email,
    subject: `${code} is your Haka admin code`,
    text,
  });
  if (result.error) console.error("[admin] code email rejected:", result.error);
}
