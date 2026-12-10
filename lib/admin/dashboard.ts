import "server-only";
import { mustDb } from "@/lib/admin/db";
import type { LeadRow } from "@/lib/admin/lead-view";
import { adCampaigns, adWeekly, googleSearch, leadEvents, weekly as ga4Weekly, type Window } from "@/lib/google/metrics";

// The /admin dashboard's numbers (ADMIN-PLAN Phase 2). Leads come from our own
// table; visitors, lead events and Google Ads spend from GA4 (Ads is linked to it).
// Search Console isn't connected yet. Anything missing comes back null and the
// page shows an empty state instead of a number.

export const RANGES = [
  { key: "7d", label: "1 week", period: "the last week", days: 7, weeks: 12 },
  { key: "30d", label: "1 month", period: "the last month", days: 30, weeks: 12 },
  { key: "90d", label: "3 months", period: "the last 3 months", days: 90, weeks: 13 },
  { key: "all", label: "All time", period: "all time", days: null, weeks: null },
] as const;
export type Range = (typeof RANGES)[number];
export const pickRange = (key?: string): Range => RANGES.find((r) => r.key === key) ?? RANGES[1];

const TZ = "America/Denver";
// People reaching out: forms, hand-added leads and Call taps. Guide sign-ups aren't asking for a quote.
const REACHED_OUT = "kind <> 'guide'";
// describeSource() writes "Google Ads click", "Microsoft Ads click", "Reddit Ads click".
const FROM_ADS = "source ilike '%Ads click%'";

export type Trend = "good" | "flat" | "bad" | "none";

/** Green / yellow / red: moving the good way, within ±10%, or the bad way. Up is good for both tiles. */
export function trend(now: number, before: number | null): Trend {
  if (before == null) return "none";
  if (before === 0) return now === 0 ? "flat" : "good";
  const change = (now - before) / before;
  return Math.abs(change) <= 0.1 ? "flat" : change > 0 ? "good" : "bad";
}

export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;

export async function loadDashboard(range: Range) {
  const sql = mustDb();
  const since = range.days == null ? null : sql`now() - make_interval(days => ${range.days})`;
  const inRange = (col: string) => (since ? sql`${sql.unsafe(col)} > ${since}` : sql`true`);
  const inPrev = (col: string) =>
    range.days == null
      ? sql`false`
      : sql`${sql.unsafe(col)} <= now() - make_interval(days => ${range.days})
            and ${sql.unsafe(col)} > now() - make_interval(days => ${range.days * 2})`;

  const [s] = await sql<{ waiting: number; reached: number; reached_prev: number; won_ads: number; won_ads_prev: number; won_ads_jobs: number; first: Date | null }[]>`
    select
      count(*) filter (where status = 'new' and kind in ('contact','manual'))::int                 as waiting,
      count(*) filter (where ${sql.unsafe(REACHED_OUT)} and ${inRange("created_at")})::int           as reached,
      count(*) filter (where ${sql.unsafe(REACHED_OUT)} and ${inPrev("created_at")})::int            as reached_prev,
      coalesce(sum(won_amount) filter (where status = 'won' and ${sql.unsafe(FROM_ADS)} and ${inRange("updated_at")}), 0)::int as won_ads,
      coalesce(sum(won_amount) filter (where status = 'won' and ${sql.unsafe(FROM_ADS)} and ${inPrev("updated_at")}), 0)::int  as won_ads_prev,
      count(*) filter (where status = 'won' and ${sql.unsafe(FROM_ADS)} and ${inRange("updated_at")})::int as won_ads_jobs,
      min(created_at) as first
    from leads`;

  // The weekly chart spans the range; "all" goes back to the first lead (12 weeks at least, 3 years at most).
  const chartWeeks =
    range.weeks ?? Math.min(156, Math.max(12, s.first ? Math.ceil((Date.now() - new Date(s.first).getTime()) / 6048e5) : 12));
  const weeks = Math.max(12, chartWeeks); // sparklines always need the last 12

  // One row per Denver week (Monday start), oldest first, zeros included.
  const weekly = await sql<{ week: Date; leads: number; won_ads: number }[]>`
    with w as (
      select generate_series(
        date_trunc('week', now() at time zone ${TZ}) - make_interval(weeks => ${weeks - 1}),
        date_trunc('week', now() at time zone ${TZ}),
        interval '1 week') as week
    )
    select w.week,
      (select count(*) from leads l where ${sql.unsafe(REACHED_OUT)}
         and date_trunc('week', l.created_at at time zone ${TZ}) = w.week)::int as leads,
      (select coalesce(sum(won_amount), 0) from leads l where l.status = 'won' and ${sql.unsafe(FROM_ADS)}
         and date_trunc('week', l.updated_at at time zone ${TZ}) = w.week)::int as won_ads
    from w order by w.week`;

  const last12 = weekly.slice(-12);
  // With no previous period ("all time"), colour by the last 4 weeks against the 4 before.
  const halves = (xs: number[]) => [xs.slice(-4).reduce((a, b) => a + b, 0), xs.slice(-8, -4).reduce((a, b) => a + b, 0)] as const;
  const leadSpark = last12.map((w) => w.leads);
  const wonSpark = last12.map((w) => w.won_ads);

  // Open leads with their history: how many other times this person reached out
  // (same phone digits or same email), and when we first heard from them.
  const callBack = await sql<(LeadRow & { updated_at: Date | null; repeats: number; first_seen: Date })[]>`
    select l.*, coalesce(h.repeats, 0)::int as repeats, coalesce(h.first_seen, l.created_at) as first_seen
    from leads l
    left join lateral (
      select count(*) as repeats, min(o.created_at) as first_seen from leads o
      where o.id <> l.id and (
        (l.phone is not null and length(regexp_replace(l.phone, '\D', '', 'g')) >= 7
          and regexp_replace(o.phone, '\D', '', 'g') = regexp_replace(l.phone, '\D', '', 'g'))
        or (l.email is not null and lower(o.email) = lower(l.email)))
    ) h on true
    where l.kind in ('contact','manual') and l.status in ('new','called','quoting')
    order by (l.status = 'new') desc, l.created_at desc
    limit 12`;
  const [{ open }] = await sql<{ open: number }[]>`
    select count(*)::int as open from leads where kind in ('contact','manual') and status in ('new','called','quoting')`;

  // GA4 windows. "all" starts before the site's GA4 property existed; GA4 just returns what it has.
  const cur: Window = range.days == null ? { start: "2020-01-01", end: "today" } : { start: `${range.days - 1}daysAgo`, end: "today" };
  const prev: Window | null = range.days == null ? null : { start: `${range.days * 2 - 1}daysAgo`, end: `${range.days}daysAgo` };
  const chartWin: Window = { start: `${weeks * 7}daysAgo`, end: "today" };
  const [gWeeks, gLeads, gLeadsPrev, camps, campsPrev, spendWeeks, gsc, gscPrev, gscChart] = await Promise.all([
    ga4Weekly(chartWin),
    leadEvents(cur),
    prev ? leadEvents(prev) : null,
    adCampaigns(cur),
    prev ? adCampaigns(prev) : null,
    adWeekly(chartWin),
    googleSearch(cur),
    prev ? googleSearch(prev) : null,
    googleSearch({ start: `${12 * 7}daysAgo`, end: "today" }),
  ]);
  const monday = (d: Date) => new Date(d).toISOString().slice(0, 10);
  const sum = (xs: { spend: number; clicks: number; leads: number }[], k: "spend" | "clicks" | "leads") => xs.reduce((a, c) => a + c[k], 0);
  const spendSpark = spendWeeks ? last12.map((w) => spendWeeks.get(monday(w.week)) ?? 0) : null;
  const gLeadSpark = gWeeks ? last12.map((w) => gWeeks.get(monday(w.week))?.leadEvents ?? 0) : null;

  const [lastTap] = await sql<{ created_at: Date; page: string | null; source: string | null }[]>`
    select created_at, page, source from leads
    where kind = 'call' and created_at > now() - interval '7 days'
    order by created_at desc limit 1`;

  const spend = camps ? sum(camps, "spend") : null;
  const spendPrev = campsPrev ? sum(campsPrev, "spend") : null;
  const adLeads = camps ? sum(camps, "leads") : null;
  const adLeadsPrev = campsPrev ? sum(campsPrev, "leads") : null;
  const cpl = spend != null && adLeads ? spend / adLeads : null;
  const cplPrev = spendPrev != null && adLeadsPrev ? spendPrev / adLeadsPrev : null;

  return {
    waiting: s.waiting,
    // "Calls & leads": GA4's lead events (calls, forms, email taps) when GA4 is connected, else our saved leads.
    reached: gLeads != null
      ? {
          value: gLeads,
          saved: s.reached,
          source: "ga4" as const,
          change: gLeadsPrev == null ? null : gLeads - gLeadsPrev,
          trend: gLeadsPrev == null ? trend(...halves(gLeadSpark ?? leadSpark)) : trend(gLeads, gLeadsPrev),
          spark: gLeadSpark ?? leadSpark,
        }
      : {
          value: s.reached,
          saved: s.reached,
          source: "db" as const,
          change: range.days == null ? null : s.reached - s.reached_prev,
          trend: range.days == null ? trend(...halves(leadSpark)) : trend(s.reached, s.reached_prev),
          spark: leadSpark,
        },
    ads: {
      won: s.won_ads,
      jobs: s.won_ads_jobs,
      wonTrend: range.days == null ? trend(...halves(wonSpark)) : trend(s.won_ads, s.won_ads_prev),
      wonSpark,
      // Google Ads via GA4. null = not connected.
      spend,
      spendChange: spend != null && spendPrev != null ? spend - spendPrev : null,
      // Spending more isn't good or bad by itself; colour spend by cost per lead instead.
      spendTrend: cpl != null && cplPrev != null ? trend(cplPrev, cpl) : ("none" as Trend),
      spendSpark,
      clicks: camps ? sum(camps, "clicks") : null,
      clicksPrev: campsPrev ? sum(campsPrev, "clicks") : null,
      leads: adLeads,
      cpl,
      cplPrev,
      cplTrend: cpl != null && cplPrev != null ? trend(cplPrev, cpl) : ("none" as Trend), // down is good: swap the arguments
      campaigns: camps ?? [],
      weekly: spendWeeks ? weekly.slice(-chartWeeks).map((w) => ({ week: w.week, spend: spendWeeks.get(monday(w.week)) ?? 0 })) : null,
    },
    // Search Console (organic Google search). null until the service account can read it.
    google: gsc
      ? {
          value: gsc.clicks,
          impressions: gsc.impressions,
          position: gsc.position,
          trend: gscPrev ? trend(gsc.clicks, gscPrev.clicks) : ("none" as Trend),
          spark: gscChart ? last12.map((w) => {
            const from = monday(w.week);
            const to = new Date(new Date(from).getTime() + 7 * 86_400_000).toISOString().slice(0, 10);
            return gscChart.days.filter((d) => d.date >= from && d.date < to).reduce((a, d) => a + d.clicks, 0);
          }) : [],
        }
      : null,
    searches: gsc && gsc.queries.length ? gsc.queries : null,
    chart: weekly.slice(-chartWeeks).map((w) => ({
      week: w.week,
      leads: w.leads,
      clicks: null as number | null, // Search Console: not connected
      visitors: gWeeks ? (gWeeks.get(monday(w.week))?.visitors ?? 0) : null,
    })),
    callBack: callBack.map((l) => ({ ...l, id: Number(l.id) })),
    openCount: open,
    lastTap: lastTap ?? null,
  };
}

/** Jobs Pete marked won, counted on the day they were marked (Denver time). Empty if the DB is unreachable. */
export async function winsByDay(start: string): Promise<Map<string, number>> {
  try {
    const sql = mustDb();
    const rows = await sql<{ day: string; n: number }[]>`
      select to_char((updated_at at time zone ${TZ})::date, 'YYYY-MM-DD') as day, count(*)::int as n
      from leads where status = 'won' and updated_at >= ${start}::date
      group by 1`;
    return new Map(rows.map((r) => [r.day, r.n]));
  } catch {
    return new Map();
  }
}
