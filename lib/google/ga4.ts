import "server-only";
import { createSign } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// GA4 Data API with the service account, no SDK: a JWT signed with node:crypto
// (the same approach as scripts/analytics-pull.mjs).
// Production: GOOGLE_SA_JSON (the key JSON) + GA4_PROPERTY_ID.
// Local dev falls back to ~/.config/haka/ga4-key.json and ~/.config/haka/ga4-property.

type Key = { client_email: string; private_key: string };

function readLocal(name: string): string | null {
  if (process.env.NODE_ENV === "production") return null;
  const p = join(homedir(), ".config", "haka", name);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
}

function config(): { key: Key; property: string } | null {
  const raw = process.env.GOOGLE_SA_JSON || readLocal("ga4-key.json");
  const property = (process.env.GA4_PROPERTY_ID || readLocal("ga4-property") || "").trim();
  if (!raw || !property) return null;
  try {
    const key = JSON.parse(raw) as Key;
    return key.client_email && key.private_key ? { key, property } : null;
  } catch {
    return null;
  }
}

export const ga4Configured = () => config() != null;

let token: { value: string; expires: number } | null = null;

async function accessToken(key: Key): Promise<string> {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");
  const head = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64(JSON.stringify({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/analytics.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const sign = createSign("RSA-SHA256");
  sign.update(`${head}.${claims}`);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${head}.${claims}.${b64(sign.sign(key.private_key))}`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Google token: ${data.error_description || data.error}`);
  token = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return token.value;
}

export type Ga4Row = { dims: string[]; metrics: number[] };

// Reports are cached in memory for 15 minutes: GA4 data is hours behind anyway,
// and the dashboard shouldn't wait on Google every load. (The plan's nightly
// metrics_daily cache can replace this later.)
const cache = new Map<string, { at: number; rows: Ga4Row[] }>();

export async function runReport(body: Record<string, unknown>): Promise<Ga4Row[]> {
  const cfg = config();
  if (!cfg) throw new Error("GA4 not configured");
  const k = JSON.stringify(body);
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.rows;
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${cfg.property}:runReport`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(cfg.key)}`, "Content-Type": "application/json" },
    body: k,
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`GA4 ${res.status}: ${data.error?.message ?? "error"}`);
  const rows: Ga4Row[] = (data.rows ?? []).map((r: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }) => ({
    dims: (r.dimensionValues ?? []).map((d) => d.value),
    metrics: (r.metricValues ?? []).map((m) => Number(m.value)),
  }));
  cache.set(k, { at: Date.now(), rows });
  return rows;
}

/** GA4's isoYearIsoWeek ("202649") → that ISO week's Monday as YYYY-MM-DD. */
export function isoWeekMonday(yw: string): string {
  const year = Number(yw.slice(0, 4));
  const week = Number(yw.slice(4));
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86_400_000 + (week - 1) * 7 * 86_400_000);
  return monday.toISOString().slice(0, 10);
}
