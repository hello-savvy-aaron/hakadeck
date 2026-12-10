import Link from "next/link";
import { mustDb } from "@/lib/admin/db";
import { LeadCard } from "@/components/admin/lead-card";
import { money, type LeadRow } from "@/lib/admin/lead-view";

// The leads screen ("Who do I call?"): one column of cards, the full list.
// The dashboard at /admin shows the newest few; this is everything.
export const dynamic = "force-dynamic";

const TABS = [
  // Real leads stay open until Won/Lost; call taps and guide sign-ups only until "Got it".
  { key: "open", label: "Open", where: "(kind in ('contact','manual') and status in ('new','called','quoting')) or (kind in ('call','guide') and status = 'new')" },
  { key: "won", label: "Won", where: "status = 'won'" },
  { key: "lost", label: "Lost", where: "status = 'lost'" },
  { key: "all", label: "All", where: "true" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default async function Leads({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const tab = TABS.find((t) => t.key === show) ?? TABS[0];
  const sql = mustDb();

  const [stats] = await sql<{ fresh: number; glance: number; month: number; won_month: number; won_dollars: number; open: number; won: number; lost: number; all: number }[]>`
    select
      count(*) filter (where status = 'new' and kind in ('contact','manual'))::int as fresh,
      count(*) filter (where status = 'new' and kind in ('call','guide'))::int     as glance,
      count(*) filter (where kind <> 'guide' and created_at > date_trunc('month', now() at time zone 'America/Denver') at time zone 'America/Denver')::int as month,
      count(*) filter (where status = 'won' and updated_at > now() - interval '30 days')::int as won_month,
      coalesce(sum(won_amount) filter (where status = 'won' and updated_at > now() - interval '30 days'), 0)::int as won_dollars,
      count(*) filter (where ${sql.unsafe(TABS[0].where)})::int                     as open,
      count(*) filter (where status = 'won')::int                                  as won,
      count(*) filter (where status = 'lost')::int                                 as lost,
      count(*)::int                                                                as all
    from leads`;

  // bigserial ids come back as strings; the cards and actions want numbers.
  const rows = await sql<LeadRow[]>`
    select * from leads where ${sql.unsafe(tab.where)}
    order by (status = 'new' and kind in ('contact','manual')) desc, created_at desc
    limit 200`;
  const leads = rows.map((l) => ({ ...l, id: Number(l.id) }));

  const counts: Record<Tab, number> = { open: stats.open, won: stats.won, lost: stats.lost, all: stats.all };
  const now = new Date().toISOString();

  return (
    <div className="pb-24">
      <section className="mb-5">
        <p className="font-display text-4xl leading-none font-bold">
          {stats.fresh === 0 ? "All caught up" : `${stats.fresh} to call back`}
        </p>
        <p className="mt-2 text-sm text-neutral-600">
          {stats.month} reached out this month
          {stats.won_month > 0 && ` · ${stats.won_month} won in 30 days${stats.won_dollars ? ` (${money(stats.won_dollars)})` : ""}`}
        </p>
        {stats.glance > 0 && (
          <p className="text-sm text-neutral-600">
            Plus {stats.glance} to glance at (call taps, guide sign-ups)
          </p>
        )}
      </section>

      <nav className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4" aria-label="Filter leads">
        {TABS.map((t) => (
          <Link key={t.key} href={t.key === "open" ? "/admin/leads" : `/admin/leads?show=${t.key}`} aria-current={t.key === tab.key ? "page" : undefined}
            className={`flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium ${t.key === tab.key ? "bg-black text-white" : "border border-neutral-300"}`}>
            {t.label} <span className="ml-1.5 opacity-60">{counts[t.key]}</span>
          </Link>
        ))}
      </nav>

      {leads.length === 0 ? (
        <p className="py-10 text-center text-neutral-500">
          {tab.key === "open" ? "Nothing open. New leads land here the moment they come in." : "Nothing here yet."}
        </p>
      ) : (
        <ul className="space-y-3">
          {leads.map((l) => <LeadCard key={l.id} lead={l} now={now} />)}
        </ul>
      )}

      <Link href="/admin/leads/new"
        className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] flex h-14 items-center rounded-full bg-black px-6 font-semibold text-white shadow-lg">
        + Add lead
      </Link>
    </div>
  );
}
