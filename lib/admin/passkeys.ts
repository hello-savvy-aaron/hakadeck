import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { mustDb } from "@/lib/admin/db";
import { isAllowed, normalizeEmail, siteOrigin } from "@/lib/admin/auth";

// Face ID / Touch ID passkeys. Sign-in uses a discoverable credential, so the
// phone offers Pete's passkey without him typing his email.

const CHALLENGE_COOKIE = "haka_admin_challenge";

async function saveChallenge(challenge: string, email: string | null) {
  const id = randomBytes(18).toString("base64url");
  const sql = mustDb();
  await sql`delete from admin_challenges where expires_at < now()`;
  await sql`
    insert into admin_challenges (id, challenge, email, expires_at)
    values (${id}, ${challenge}, ${email}, now() + interval '5 minutes')`;
  (await cookies()).set(CHALLENGE_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/admin/auth",
    maxAge: 300,
  });
}

/** The challenge this browser was handed, used up on read. */
async function takeChallenge(): Promise<{ challenge: string; email: string | null } | null> {
  const jar = await cookies();
  const id = jar.get(CHALLENGE_COOKIE)?.value;
  if (!id) return null;
  jar.delete(CHALLENGE_COOKIE);
  const [row] = await mustDb()<{ challenge: string; email: string | null }[]>`
    delete from admin_challenges where id = ${id} and expires_at > now()
    returning challenge, email`;
  return row ?? null;
}

export async function registrationOptions(email: string) {
  const { rpID } = await siteOrigin();
  const e = normalizeEmail(email);
  const existing = await mustDb()<{ id: string; transports: string[] | null }[]>`
    select id, transports from admin_passkeys where email = ${e}`;
  const options = await generateRegistrationOptions({
    rpName: "Haka Admin",
    rpID,
    userName: e,
    userDisplayName: e,
    attestationType: "none",
    excludeCredentials: existing.map((c) => ({
      id: c.id,
      transports: (c.transports ?? undefined) as never,
    })),
    authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
  });
  await saveChallenge(options.challenge, e);
  return options;
}

export async function finishRegistration(
  email: string,
  response: RegistrationResponseJSON,
  label: string | null,
): Promise<boolean> {
  const saved = await takeChallenge();
  if (!saved || saved.email !== normalizeEmail(email)) return false;
  const { origin, rpID } = await siteOrigin();
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge: saved.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: false,
  });
  if (!result.verified || !result.registrationInfo) return false;
  const c = result.registrationInfo.credential;
  await mustDb()`
    insert into admin_passkeys (id, email, public_key, counter, transports, label)
    values (${c.id}, ${saved.email}, ${Buffer.from(c.publicKey)}, ${c.counter},
            ${c.transports ?? null}, ${label?.slice(0, 60) ?? null})
    on conflict (id) do nothing`;
  return true;
}

export async function authenticationOptions() {
  const { rpID } = await siteOrigin();
  const options = await generateAuthenticationOptions({ rpID, userVerification: "preferred" });
  await saveChallenge(options.challenge, null);
  return options;
}

/** Verify a Face ID sign-in. Returns the email it belongs to, or null. */
export async function finishAuthentication(response: AuthenticationResponseJSON): Promise<string | null> {
  const saved = await takeChallenge();
  if (!saved) return null;
  const sql = mustDb();
  const [row] = await sql<{ id: string; email: string; public_key: Buffer; counter: string; transports: string[] | null }[]>`
    select id, email, public_key, counter, transports from admin_passkeys where id = ${response.id}`;
  if (!row || !isAllowed(row.email)) return null;
  const { origin, rpID } = await siteOrigin();
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: saved.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: false,
    credential: {
      id: row.id,
      publicKey: new Uint8Array(row.public_key),
      counter: Number(row.counter),
      transports: row.transports ?? undefined,
    },
  });
  if (!result.verified) return null;
  await sql`
    update admin_passkeys set counter = ${result.authenticationInfo.newCounter}, last_used = now()
    where id = ${row.id}`;
  return row.email;
}
