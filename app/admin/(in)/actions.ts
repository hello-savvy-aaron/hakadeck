"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import { mustDb } from "@/lib/admin/db";
import { LOST_REASONS, STATUSES, type Status } from "@/lib/admin/lead-view";

// Every action re-checks the session: a Server Action is a public POST endpoint.

const id = z.number().int().positive();

export async function setStatus(leadId: number, status: Status) {
  await requireAdmin();
  id.parse(leadId);
  z.enum(STATUSES).parse(status);
  await mustDb()`
    update leads set status = ${status}, updated_at = now(),
      won_amount  = case when ${status} = 'won'  then won_amount  else null end,
      lost_reason = case when ${status} = 'lost' then lost_reason else null end
    where id = ${leadId}`;
  refresh();
}

/** Tapping Call on a new lead marks it Called; it never moves a lead backwards. */
export async function markCalled(leadId: number) {
  await requireAdmin();
  id.parse(leadId);
  await mustDb()`update leads set status = 'called', updated_at = now() where id = ${leadId} and status = 'new'`;
  refresh();
}

export async function markWon(leadId: number, amount: number | null) {
  await requireAdmin();
  id.parse(leadId);
  const dollars = amount == null ? null : z.number().int().min(0).max(10_000_000).parse(amount);
  await mustDb()`
    update leads set status = 'won', won_amount = ${dollars}, lost_reason = null, updated_at = now()
    where id = ${leadId}`;
  refresh();
}

export async function markLost(leadId: number, reason: string) {
  await requireAdmin();
  id.parse(leadId);
  z.enum(LOST_REASONS).parse(reason);
  await mustDb()`
    update leads set status = 'lost', lost_reason = ${reason}, won_amount = null, updated_at = now()
    where id = ${leadId}`;
  refresh();
}

export async function saveNote(leadId: number, note: string) {
  await requireAdmin();
  id.parse(leadId);
  const text = z.string().max(2000).parse(note).trim();
  await mustDb()`update leads set note = ${text || null}, updated_at = now() where id = ${leadId}`;
  refresh();
}

const manualSchema = z.object({
  name: z.string().trim().min(1, "Add a name.").max(100),
  phone: z.string().trim().max(40),
  email: z.string().trim().max(120),
  city: z.string().trim().max(80),
  project: z.string().trim().max(200),
  theirSource: z.string().trim().max(60),
  note: z.string().trim().max(2000),
});

// The typed values ride back with an error, so the form can refill itself
// (React clears a form after its action runs).
export type AddLeadState = { error?: string; values?: Record<string, string>; tries?: number } | undefined;

/** A lead from somewhere the site can't see: a phone call, a referral, a yard sign. */
export async function addLead(prev: AddLeadState, form: FormData): Promise<AddLeadState> {
  await requireAdmin();
  const get = (k: string) => String(form.get(k) ?? "");
  const values = Object.fromEntries(
    ["name", "phone", "email", "city", "project", "theirSource", "note"].map((k) => [k, get(k)]),
  );
  const fail = (error: string): AddLeadState => ({ error, values, tries: (prev?.tries ?? 0) + 1 });
  const parsed = manualSchema.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.");
  const d = parsed.data;
  if (!d.phone && !d.email) return fail("Add a phone number or email.");
  await mustDb()`
    insert into leads (kind, name, phone, email, city, project, their_source, source, note, emailed)
    values ('manual', ${d.name}, ${d.phone || null}, ${d.email || null}, ${d.city || null},
            ${d.project || null}, ${d.theirSource || null}, 'Added by hand', ${d.note || null}, true)`;
  redirect("/admin/leads");
}
