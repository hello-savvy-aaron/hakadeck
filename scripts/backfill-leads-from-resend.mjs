#!/usr/bin/env node
/**
 * Rebuild leads rows from the lead emails in Resend's log, for leads the site
 * emailed but never saved (production had no working database before 10 Dec 2026).
 *
 *   node scripts/backfill-leads-from-resend.mjs                 dry run: counts only, no names
 *   node scripts/backfill-leads-from-resend.mjs --sql out.sql   also write idempotent INSERTs
 *
 * Apply the SQL with: supabase db query --linked -f out.sql  (or psql).
 * Safe to re-run: each INSERT skips itself when a lead of the same kind already
 * exists within 2 minutes of the email. The SQL holds personal details: keep it
 * out of the repo and delete it after applying.
 *
 * Needs RESEND_API_KEY (read from the environment or .env.local).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const SINCE = "2026-11-14";
const sqlOut = process.argv.includes("--sql") ? process.argv[process.argv.indexOf("--sql") + 1] : null;

function env(name) {
  if (process.env[name]) return process.env[name];
  if (existsSync(".env.local")) {
    const line = readFileSync(".env.local", "utf8").split("\n").find((l) => l.startsWith(`${name}=`));
    if (line) return line.slice(name.length + 1).trim().replace(/^"|"$/g, "");
  }
  throw new Error(`${name} is not set`);
}
const KEY = env("RESEND_API_KEY");

async function api(path) {
  for (let i = 0; i < 5; i++) {
    const res = await fetch(`https://api.resend.com${path}`, { headers: { Authorization: `Bearer ${KEY}` } });
    if (res.status === 429) { await new Promise((r) => setTimeout(r, 1200)); continue; }
    if (!res.ok) throw new Error(`Resend ${res.status} on ${path}: ${await res.text()}`);
    return res.json();
  }
  throw new Error("Resend kept rate-limiting");
}

async function listAll() {
  const out = [];
  let after = null;
  for (;;) {
    const page = await api(`/emails?limit=100${after ? `&after=${after}` : ""}`);
    out.push(...page.data);
    if (!page.has_more || !page.data.length) break;
    after = page.data.at(-1).id;
  }
  return out;
}

function kindOf(subject = "") {
  if (subject.startsWith("🔥 New lead")) return "contact";
  if (subject.startsWith("📞 Call button tapped")) return "call";
  if (subject.startsWith("Guide download") || subject.startsWith("Newsletter signup")) return "guide";
  return null;
}

const field = (text, label) => {
  const m = text.match(new RegExp(`^${label}: (.*)$`, "m"));
  return m ? m[1].trim() : null;
};

function parse(kind, mail) {
  const text = mail.text ?? "";
  if (kind === "contact") {
    const size = field(text, "Approx. size");
    const project = [field(text, "About"), size && `~${size}`, field(text, "Features")].filter(Boolean).join(" · ") || null;
    const photos = Number(field(text, "Photos")?.match(/\d+/)?.[0] ?? 0);
    // The note sits between the blank line after the fields and "— Visitor context —".
    const note = text.split("— Visitor context —")[0].split(/\n\s*\n/).slice(1).join("\n\n").trim();
    return {
      name: field(text, "Name"), phone: field(text, "Phone"), email: field(text, "Email"),
      their_source: field(text, "How they found us \\(their answer\\)"), project,
      message: note && note !== "(no note)" ? note : null, photo_count: photos, page: null,
    };
  }
  if (kind === "call") return { page: field(text, "Called from page") };
  return { email: (mail.subject.split(": ").pop() || "").trim() || null, project: mail.subject.split(":")[0] };
}

const q = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);

const all = (await listAll()).filter((m) => m.created_at >= SINCE);
const leads = [];
const skipped = {};
for (const m of all) {
  const kind = kindOf(m.subject);
  // Count other mail by type only: subjects can hold sign-in codes or names.
  if (!kind) { const t = /admin code|sign in/i.test(m.subject ?? "") ? "sign-in" : "other"; skipped[t] = (skipped[t] ?? 0) + 1; continue; }
  const full = await api(`/emails/${m.id}`);
  leads.push({ kind, at: m.created_at, ...parse(kind, full) });
}

// Counts only: no names, emails or phone numbers on screen.
const byKind = {};
const byWeek = {};
for (const l of leads) {
  byKind[l.kind] = (byKind[l.kind] ?? 0) + 1;
  const wk = l.at.slice(0, 10);
  byWeek[wk] = (byWeek[wk] ?? 0) + 1;
}
console.log(`Resend emails since ${SINCE}: ${all.length}`);
console.log("Lead emails by kind:", byKind);
console.log("Lead emails by day:", byWeek);
console.log("Not lead emails (skipped):", skipped);
console.log(`Contact leads with a phone: ${leads.filter((l) => l.phone).length}, with an email: ${leads.filter((l) => l.email && l.kind === "contact").length}`);

if (sqlOut) {
  const cols = ["kind", "created_at", "name", "email", "phone", "project", "message", "their_source", "source", "page", "photo_count", "emailed", "note"];
  const stmts = leads.map((l) => {
    const vals = [q(l.kind), `${q(l.at)}::timestamptz`, q(l.name), q(l.email), q(l.phone), q(l.project), q(l.message),
      q(l.their_source), q("Rebuilt from email"), q(l.page), l.photo_count ?? 0, "true", q("Rebuilt from the Resend email log")];
    return `insert into leads (${cols.join(", ")})\nselect ${vals.join(", ")}\nwhere not exists (select 1 from leads where kind = ${q(l.kind)} and abs(extract(epoch from created_at - ${q(l.at)}::timestamptz)) < 120);`;
  });
  writeFileSync(sqlOut, `begin;\n${stmts.join("\n")}\ncommit;\n`, { mode: 0o600 });
  console.log(`Wrote ${stmts.length} idempotent inserts to ${sqlOut}`);
} else {
  console.log("Dry run: nothing written. Add --sql <file> to write the INSERTs.");
}
