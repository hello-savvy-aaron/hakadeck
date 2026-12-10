import "server-only";
import { db } from "@/lib/admin/db";
import { describeSource, geoFromHeaders, type AttributionPayload } from "@/lib/visitor-context";

export type LeadKind = "contact" | "guide" | "call";

export type NewLead = {
  kind: LeadKind;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  project?: string | null;
  message?: string | null;
  theirSource?: string | null;
  page?: string | null;
  photoCount?: number;
  attribution?: AttributionPayload;
};

/**
 * Save a lead before it's emailed. Never throws: a database hiccup must not
 * cost Pete the email, and a failed email must not cost him the lead. Returns
 * the row id (to mark it emailed afterwards), or null when nothing was saved.
 */
export async function saveLead(req: Request, lead: NewLead): Promise<number | null> {
  const sql = db();
  if (!sql) {
    console.error(`[leads] NOT SAVED (${lead.kind}): DATABASE_URL is not set`);
    return null;
  }
  try {
    const { location } = geoFromHeaders(req);
    const a = lead.attribution ?? null;
    const [row] = await sql<{ id: number }[]>`
      insert into leads (kind, name, email, phone, city, project, message,
                         their_source, source, page, attribution, photo_count)
      values (${lead.kind}, ${lead.name || null}, ${lead.email || null}, ${lead.phone || null},
              ${location}, ${lead.project || null}, ${lead.message || null},
              ${lead.theirSource || null}, ${describeSource(a)},
              ${lead.page || a?.landingPage || null},
              ${a ? sql.json(a as never) : null}, ${lead.photoCount ?? 0})
      returning id`;
    return row?.id ?? null;
  } catch (err) {
    console.error(`[leads] NOT SAVED (${lead.kind}): database error:`, err);
    return null;
  }
}

/** Mark a saved lead as delivered by email. Never throws. */
export async function markEmailed(id: number | null): Promise<void> {
  const sql = db();
  if (!sql || id == null) return;
  try {
    await sql`update leads set emailed = true where id = ${id}`;
  } catch (err) {
    console.error("[leads] mark emailed failed:", err);
  }
}

/**
 * A warning line for the top of Pete's email when the lead wasn't saved, so a
 * broken database shows up in his inbox instead of only in a log nobody reads.
 */
export function notSavedNote(leadId: number | null): string {
  return leadId == null
    ? "⚠️ This lead was NOT saved to the admin (database problem). Add it by hand at hakadecks.com/admin/leads/new.\n\n"
    : "";
}
