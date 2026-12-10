import Link from "next/link";
import { CallBackRow } from "@/components/admin/call-back-row";
import { PasskeyPrompt } from "@/components/admin/passkey-prompt";
import { RANGES, loadDashboard, pickRange, type Trend } from "@/lib/admin/dashboard";
import { money, shortSource, when } from "@/lib/admin/lead-view";

// Admin home: "Is it working?" (ADMIN-PLAN Phase 2). Desktop-first, stacks on a phone.
// Leads come from our table; visitors, lead events and ad spend from GA4. Search Console isn't
// connected yet, so its panels say what's missing instead of showing numbers.
export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

const COLOR: Record<Trend, string> = { good: "#4cc27a", flat: "#e0b400", bad: "#ef4444", none: "#a3a3a3" };
const card = "rounded-2xl border border-neutral-800 bg-neutral-950";

function greeting(now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", hourCycle: "h23" }).format(now));
  return h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
}

/** Points for a 96×40 sparkline. */
function sparkPoints(xs: number[]) {
  const max = Math.max(...xs, 1);
  return xs.map((v, i) => `${(i * 92) / Math.max(xs.length - 1, 1) + 2},${37 - (v / max) * 32}`).join(" ");
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const usd2 = (n: number) => `$${n.toFixed(2)}`;

function Tile({ label, value, delta, sub, trend, spark, empty, href }: {
  label: string; value?: string; delta?: string; sub: string; trend?: Trend; spark?: number[]; empty?: string; href?: string;
}) {
  const color = COLOR[trend ?? "none"];
  const Box = href ? "a" : "div";
  return (
    <Box href={href} className={`${card} block p-5 ${href ? "hover:border-neutral-600" : ""}`}>
      <p className="text-sm text-neutral-400">{label}</p>
      {empty ? (
        <>
          <p className="mt-1.5 font-display text-4xl font-extrabold text-neutral-600">—</p>
          <p className="mt-0.5 text-sm text-neutral-400">{empty}</p>
          <div className="mt-3 h-12 rounded border border-dashed border-neutral-800" aria-hidden />
        </>
      ) : (
        <>
          <p className="mt-1.5 flex items-baseline gap-2.5">
            <span className="font-display text-4xl font-extrabold">{value}</span>
            {delta && <span className="text-[15px] font-bold" style={{ color }}>{delta}</span>}
          </p>
          <p className="mt-0.5 text-sm text-neutral-400">{sub}</p>
          <svg width="100%" height="48" viewBox="0 0 96 40" preserveAspectRatio="none" role="img" aria-label="Last 12 weeks" className="mt-3 block">
            <polyline points={sparkPoints(spark ?? [])} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </>
      )}
    </Box>
  );
}

/** A small stat in the ad-spend section. */
function Stat({ label, value, note, trend }: { label: string; value: string; note?: string; trend?: Trend }) {
  return (
    <div>
      <p className="text-sm text-neutral-400">{label}</p>
      <p className="mt-1 font-display text-3xl font-extrabold">{value}</p>
      {note && <p className="mt-0.5 text-sm font-semibold" style={{ color: COLOR[trend ?? "none"] }}>{note}</p>}
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = pickRange((await searchParams).range);
  const d = await loadDashboard(range);
  const now = new Date();
  const period = range.days == null ? "all time" : `the last ${range.label}`;

  const arrow = (n: number) => `${n >= 0 ? "▲" : "▼"} ${Math.abs(n)}`;
  const leadDelta = d.reached.change == null ? undefined : arrow(d.reached.change);
  const a = d.ads;

  // Leads ×10 share the visitors' axis, so the two lines can be compared by eye.
  const hasVisitors = d.chart.some((w) => w.visitors != null);
  const max = Math.max(...d.chart.map((w) => Math.max(w.leads * 10, w.visitors ?? 0)), 10);
  const n = d.chart.length;
  const x = (i: number) => (i * 600) / Math.max(n - 1, 1);
  const y = (v: number) => 185 - (v / max) * 160;
  const leadLine = d.chart.map((w, i) => `${x(i)},${y(w.leads * 10)}`).join(" ");
  const visitorLine = d.chart.map((w, i) => `${x(i)},${y(w.visitors ?? 0)}`).join(" ");
  const spendMax = Math.max(...(a.weekly ?? []).map((w) => w.spend), 1);
  const weekLabel = (w: Date) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(w));

  return (
    <main className="flex-1 bg-black text-white">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-4 pt-7 pb-12 sm:px-6">
        <div className="text-black [&>div]:mb-0 [&>div]:bg-white"><PasskeyPrompt /></div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight">{greeting(now)}, Pete</h1>
            <p className="mt-1.5 text-neutral-400">
              {d.waiting === 0 ? "Nobody is waiting on a call back." : `${d.waiting} ${d.waiting === 1 ? "person is" : "people are"} waiting on a call back.`}
            </p>
          </div>
          <nav className="flex gap-0.5 rounded-xl border border-neutral-700 p-1" aria-label="Time range">
            {RANGES.map((r) => (
              <Link key={r.key} href={r.key === "30d" ? "/admin" : `/admin?range=${r.key}`} aria-current={r.key === range.key ? "page" : undefined}
                className={`flex h-9 items-center rounded-lg px-3 text-[13px] font-semibold ${r.key === range.key ? "bg-white text-black" : "text-neutral-400 hover:text-white"}`}>
                {r.label}
              </Link>
            ))}
          </nav>
        </div>

        <section className="grid gap-4 md:grid-cols-3" aria-label="Is it working?">
          <Tile label="Calls & leads" value={String(d.reached.value)} delta={leadDelta}
            sub={d.reached.source === "ga4"
              ? `calls, forms & email taps, ${period} · ${d.reached.saved} in your leads list`
              : `people reached out, ${period}`}
            trend={d.reached.trend} spark={d.reached.spark} />
          <Tile label="Found you on Google" sub="" empty="Shows Google searches, map calls and directions once Search Console and Google Business are connected." />
          {a.spend != null ? (
            <Tile href="#ads" label="Ad money → jobs" value={usd(a.spend)}
              delta={a.won > 0 ? `won ${money(a.won)}` : undefined}
              sub={`spent on ads, ${period}${a.cpl != null ? ` · ${usd2(a.cpl)} per lead` : ""}`}
              trend={a.spendTrend} spark={a.spendSpark ?? []} />
          ) : a.won > 0 ? (
            <Tile href="#ads" label="Ad money → jobs" value={money(a.won)} sub={`won from ${a.jobs} ad lead${a.jobs === 1 ? "" : "s"}, ${period} · ad spend not connected yet`}
              trend={a.wonTrend} spark={a.wonSpark} />
          ) : (
            <Tile label="Ad money → jobs" sub="" empty="Ad spend shows once Google Analytics is connected. Mark jobs Won on the leads screen to see what ads earned." />
          )}
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="min-w-0">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-display text-2xl font-extrabold">Call these back</h2>
              <Link href="/admin/leads" className="text-sm text-haka-sky">All leads →</Link>
            </div>
            <div className={`${card} overflow-hidden`}>
              {d.callBack.length === 0 ? (
                <p className="px-5 py-10 text-center text-neutral-400">All caught up. New leads land here the moment they come in.</p>
              ) : (
                <ul>{d.callBack.map((l) => <CallBackRow key={l.id} lead={l} now={now.toISOString()} />)}</ul>
              )}
              {d.lastTap && (
                <p className="bg-neutral-950 px-5 py-3.5 text-sm text-neutral-400">
                  Someone tapped <b className="text-white">Call</b>
                  {d.lastTap.page && ` on ${d.lastTap.page}`}
                  {shortSource(d.lastTap.source) && `, via ${shortSource(d.lastTap.source)}`} · {when(new Date(d.lastTap.created_at), now)}
                </p>
              )}
            </div>
            <Link href="/admin/leads/new" className="mt-3 inline-flex h-11 items-center rounded-lg border border-dashed border-neutral-600 px-4 text-sm font-semibold">
              + Add a lead
            </Link>
          </section>

          <aside className="flex min-w-0 flex-col gap-4">
            <button disabled className="flex h-16 items-center justify-center gap-2.5 rounded-2xl bg-white text-lg font-bold text-black disabled:opacity-60" title="Posting comes in a later release">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>
              Post a job everywhere
            </button>
            <p className="-mt-2 text-center text-xs text-neutral-500">Coming soon: Instagram and Google in one tap.</p>
            <div className={`${card} p-5`}>
              <h2 className="mb-3 font-display text-lg font-extrabold">How people searched</h2>
              {d.searches ? (
                <ol className="flex flex-col gap-2.5">
                  {d.searches.map((s) => (
                    <li key={s.q} className="flex justify-between gap-3 text-sm"><span className="text-neutral-200">{s.q}</span><span className="text-neutral-400">{s.n}</span></li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-neutral-400">The top Google searches that found you show here once Search Console is connected.</p>
              )}
            </div>
          </aside>
        </div>

        <section className={`${card} p-5`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-2">
            <h2 className="font-display text-2xl font-extrabold">Do the numbers line up?</h2>
            <div className="flex flex-wrap gap-4 text-[13px] text-neutral-300">
              <span className="text-neutral-500"><i className="mr-1.5 inline-block h-[3px] w-3.5 bg-neutral-600 align-middle" />Google clicks (not connected)</span>
              {hasVisitors
                ? <span><i className="mr-1.5 inline-block h-[3px] w-3.5 bg-haka-sky align-middle" />Site visitors</span>
                : <span className="text-neutral-500"><i className="mr-1.5 inline-block h-[3px] w-3.5 bg-neutral-600 align-middle" />Site visitors (not connected)</span>}
              <span><i className="mr-1.5 inline-block h-[3px] w-3.5 bg-haka-teal align-middle" />Leads ×10</span>
            </div>
          </div>
          <svg width="100%" height="200" viewBox="0 0 600 200" preserveAspectRatio="none" role="img"
            aria-label={`Site visitors and leads per week, last ${n} weeks.`} className="mt-4 block">
            {[50, 100, 150].map((y) => <line key={y} x1="0" y1={y} x2="600" y2={y} stroke="#222" />)}
            {hasVisitors && <polyline points={visitorLine} fill="none" stroke="#85c7f2" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
            <polyline points={leadLine} fill="none" stroke="#729b79" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
          <div className="mt-1.5 flex justify-between text-xs text-neutral-500">
            <span>Week of {weekLabel(d.chart[0].week)}</span>
            <span>This week</span>
          </div>
          <p className="mt-3 text-sm text-neutral-400">
            {hasVisitors
              ? "Visitors from Google Analytics; leads from your leads list. Google clicks join once Search Console is connected."
              : "Google clicks (Search Console) and site visitors (Google Analytics) join this chart once the Google service account is added to the site."}
          </p>
        </section>

        <section id="ads" className={`${card} scroll-mt-20 p-5`}>
          <h2 className="font-display text-2xl font-extrabold">How your ads are doing</h2>
          {a.spend == null ? (
            <p className="mt-3 text-sm text-neutral-400">Ad spend shows here once Google Analytics is connected (Google Ads reports its spend through it).</p>
          ) : a.spend === 0 ? (
            <p className="mt-3 text-sm text-neutral-400">No ad spend in {period}.</p>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-5 md:grid-cols-4">
                <Stat label="Spent on ads" value={usd(a.spend)}
                  note={a.spendChange == null ? undefined : `${a.spendChange >= 0 ? "▲" : "▼"} ${usd(Math.abs(a.spendChange))} vs before`} />
                <Stat label="Cost per lead" value={a.cpl == null ? "—" : usd2(a.cpl)} trend={a.cplTrend}
                  note={a.cpl == null ? "no leads from ads yet" : a.cplPrev == null ? undefined : `was ${usd2(a.cplPrev)}`} />
                <Stat label="Leads from ads" value={String(a.leads ?? 0)} />
                <Stat label="Clicks on ads" value={(a.clicks ?? 0).toLocaleString("en-US")}
                  note={a.clicksPrev == null ? undefined : `was ${a.clicksPrev.toLocaleString("en-US")}`} />
              </div>

              {a.weekly && (
                <>
                  <p className="mt-6 text-sm text-neutral-400">Spent each week</p>
                  <svg width="100%" height="100" viewBox={`0 0 ${a.weekly.length * 10} 100`} preserveAspectRatio="none" role="img" aria-label="Ad spend per week" className="mt-2 block">
                    {a.weekly.map((w, i) => (
                      <rect key={i} x={i * 10 + 1.5} width="7" y={100 - (w.spend / spendMax) * 96} height={(w.spend / spendMax) * 96} fill="#fff">
                        <title>{`Week of ${weekLabel(w.week)}: ${usd(w.spend)}`}</title>
                      </rect>
                    ))}
                  </svg>
                  <div className="mt-1.5 flex justify-between text-xs text-neutral-500">
                    <span>Week of {weekLabel(a.weekly[0].week)}</span><span>Top week: {usd(spendMax)}</span><span>This week</span>
                  </div>
                </>
              )}

              <div className="mt-6 rounded-xl border border-neutral-800 p-4">
                <p className="text-sm text-neutral-400">Spent vs won</p>
                {a.won > 0 ? (
                  <p className="mt-1 text-lg">
                    Spent <b>{usd(a.spend)}</b>, won <b className="text-[#4cc27a]">{money(a.won)}</b> from {a.jobs} ad job{a.jobs === 1 ? "" : "s"}
                    {" "}· <b>{(a.won / a.spend).toFixed(1)}×</b> back
                  </p>
                ) : (
                  <p className="mt-1 text-neutral-300">No jobs from ad leads marked Won yet. When you win one, mark it Won with the job amount on the <Link href="/admin/leads" className="text-haka-sky">leads screen</Link> and this shows what your ads earned.</p>
                )}
              </div>

              {a.campaigns.length > 1 && (
                <div className="mt-6 overflow-x-auto">
                  <table className="w-full min-w-[480px] text-sm">
                    <thead className="text-left text-neutral-400">
                      <tr><th className="py-2 font-medium">Campaign</th><th className="py-2 text-right font-medium">Spent</th><th className="py-2 text-right font-medium">Clicks</th><th className="py-2 text-right font-medium">Leads</th><th className="py-2 text-right font-medium">Cost per lead</th></tr>
                    </thead>
                    <tbody>
                      {a.campaigns.map((c) => (
                        <tr key={c.name} className="border-t border-neutral-800">
                          <td className="py-2.5 pr-3">{c.name}</td>
                          <td className="py-2.5 text-right">{usd(c.spend)}</td>
                          <td className="py-2.5 text-right">{c.clicks}</td>
                          <td className="py-2.5 text-right">{c.leads}</td>
                          <td className="py-2.5 text-right">{c.leads ? usd2(c.spend / c.leads) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {a.campaigns.length === 1 && <p className="mt-4 text-sm text-neutral-500">One campaign running: {a.campaigns[0].name}.</p>}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
