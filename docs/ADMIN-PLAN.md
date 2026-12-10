# Pete's Admin — plan

*Written 29 Nov 2026. For hakadecks.com (`web/`), deployed the same way as the site. Budget: Pete's $1,000 to finish out 2026.*

## v1 decisions (30 Nov 2026, with Aaron)

These replace the older text below wherever they disagree.

- **Sign-in:** Pete types `pete@hakadecks.com` once, gets a 6-digit code (the email also has a sign-in link), and is then offered **Face ID** (a passkey). From then on the sign-in page leads with one "Sign in with Face ID" button and needs no email. Sessions last 90 days and every visit restarts the clock. Allowed emails come from `ADMIN_EMAILS` (Pete + Aaron). Peabody's IP allow-list is out, because Pete is always on the move.
- **Database:** Supabase Postgres (Aaron's existing account), used as a plain database through `DATABASE_URL` (the transaction-pooler string, port 6543). Sign-in stays our own code, not Supabase Auth. The free tier pauses a project after about a week with no activity, so a daily Vercel Cron (`/api/admin/cron/keepalive`) runs one query to keep it awake.
- **Look:** black and white, with the site's sky blue (`#85c7f2`) and teal (`#729b79`) as accents. Sparklines are green (moving the good way), yellow (within ±10% of the previous period) or red (moving the bad way). "Good way" is per metric: down is good for cost per lead.
- **Traffic:** v1 reads GA4 + Search Console through the existing service account, into a nightly `metrics_daily` cache. A slim first-party Beacon (modeled on Peabody's, without its child-privacy machinery) comes in release 2, to tie a lead to the pages it read.
- **Desktop-first, works on a phone** (decided 10 Dec, replacing mobile-first): Aaron's call is to focus the dashboard design on the desktop view, while it still has to work on a phone. Breakpoints: the 4 headline numbers go 4 across → 2×2 → 1 column; the main chart + top searches row stacks; the 3 small charts stack. Building waits until Aaron reviews the revised mockup.
- **Leads:** cards on the phone, which is the v1 design. A desktop table comes later, only if Pete wants it. Every lead route saves a row *before* it emails.
- **Posting:** Instagram + Google Business Profile first (Facebook later). Google Business reviews (read + reply) join v1 if API access is approved in time. **Apply for GBP API access now**; it gates posts, reviews and Maps metrics.

## The one idea

Pete doesn't want data. He wants his phone to ring, and to know it's working. So the admin answers three questions, in this order, on his phone:

1. **Who do I need to call back?** (leads)
2. **Is the phone ringing more or less than usual?** (three numbers with sparklines)
3. **Can I get this job's photos out everywhere in one go?** (the poster)

Everything else lives one tap deeper or isn't built. Each screen has one job. No more than three numbers on a screen. Plain words, like "calls this week", never "sessions" or "CTR".

## Look

Black and white, like Pete likes. Black text on white, with one black bar for the header. The only color is a small green ▲ or red ▼ beside a number. The fonts are the site's own: Bricolage for the big numbers and Inter for everything else. Big tap targets (48px minimum), because he's using it on a phone in a truck with work gloves just off. The admin has its own layout (`app/admin/layout.tsx`), outside `(site)`, so none of the marketing header or footer loads. It carries `noindex` and is disallowed in `robots.ts`.

## What's there today (what we build on)

- Leads arrive by **email only**: `/api/contact`, `/api/guide-lead`, and `/api/call-notify` (a call-button tap with first-touch attribution). Nothing is stored. If Resend fails, the only copy is a Vercel log line.
- `scripts/analytics-pull.mjs` already pulls GA4 with a service account, using no dependencies.
- The Google Ads and Reddit pixels fire conversions. Spend isn't pulled anywhere.
- `@vercel/blob` is installed, so we have photo storage.
- Deploys are manual (`main` auto-deploy is off), so nothing ships by surprise.

## New foundations (Phase 0)

| Piece | Choice | Why |
|---|---|---|
| Database | **Supabase Postgres** (decided 30 Nov; was Neon) | Leads, posts and tokens need a real home. Free tier is plenty for one contractor. |
| Login | **Magic link** emailed through the Resend setup we already have. Allow-list: Pete + Aaron. 30-day signed cookie. Gate `/admin/*` in `proxy.ts` (Next 16's name for middleware; read `node_modules/next/dist/docs` first). | No passwords for Pete to forget. |
| Secrets | Vercel env vars: `DATABASE_URL`, `ADMIN_EMAILS`, `SESSION_SECRET`, `GOOGLE_SA_JSON`, `META_*`, `GBP_*` | Same place as the Resend key. |
| Lead capture | Every existing lead route **also writes a row** before emailing. A failed email can't lose a lead any more. | This alone is worth building. |

Tables: `leads`, `lead_events` (status changes and notes), `call_clicks`, `posts`, `post_targets` (one row per channel per post), `oauth_tokens`, `metrics_daily` (a cache, so the dashboard never waits on Google).

## Phase 1 — Leads ("Who do I call?") ⭐ the most valuable part

The admin home screen. It lists the newest leads first, each as a card:

> **Jen M. · Highlands Ranch** — *2 hours ago*
> Composite deck, ~400 sq ft, has photos
> Found you: Google search "deck builder highlands ranch"
> **[ Call ]** **[ Text ]** **[ Done ▾ ]**

- **Call** and **Text** are `tel:` and `sms:` links. Tapping Call marks the lead "Called".
- **Status** is one tap: New → Called → Quoting → **Won** ($ amount) / Lost (one-tap reason: price, timing, no answer, not our work).
- **Call-button taps** show up as a lighter "Someone tapped Call from the cost-guide page, via Google Ads". Pete can't see the caller's number, but he can match it to the call he got.
- **Leads from other places:** a "+ Add lead" button (name, phone, where from) for phone calls and referrals. Later, an **inbound email address** (`leads@…`, through Resend Inbound): when Angi, Houzz, Yelp or Nextdoor send Pete a lead email, his mail auto-forwards it there and it becomes a lead card. This is how we "hook into his email" without touching his mailbox. We set up one Gmail or Outlook forwarding filter **with him on a call** and never take his password.
- **Nudge:** a lead still "New" after 4 business hours sends Pete one email (or text, see Goodies). Speed to call-back is the biggest lever a contractor controls.

## Phase 2 — "Is it working?" (three numbers + sparklines)

A strip at the top of the home screen with three tiles and a 12-week sparkline under each:

| Tile | Source | In Pete's words |
|---|---|---|
| **Calls & leads this week** | our own `leads` + `call_clicks` | "11 people reached out (▲ 3)" |
| **People who found you on Google** | Search Console clicks + Google Business Profile calls, directions and website clicks | "Google sent you 140 people" |
| **Ad money → jobs** | Google Ads spend + Reddit spend, vs Won $ from Phase 1 | "Spent $310 on ads · won $18,400 from ad leads" |

Tapping a tile opens one detail page: a bigger chart, the top 5 searches people used to find him (from Search Console, in plain English), and best and worst weeks. Nothing more.

**Data plumbing:** a nightly Vercel Cron fills `metrics_daily`, so pages load instantly.
- **GA4 and Search Console:** move `analytics-pull.mjs` into `lib/google/` and reuse the same service account. Add it as a user in Search Console. Read the JSON key from the env, not a file.
- **Google Business Profile Performance API:** calls, direction requests and website clicks from the Maps listing. Needs the same GBP API approval as the poster, so **apply on day one**.
- **Google Ads:** the Ads API needs a developer token (Basic access, which means an application). Until that's approved, a free **Google Ads Script** inside his account emails or posts daily spend to `/api/admin/ingest` with a shared secret. It needs no approval and is about 20 lines.
- **Reddit Ads:** CSV upload or its reporting API. It's low priority if the campaign is small.
- The "won from ads" figure only works once Pete marks jobs Won. That's the hook that makes him use Phase 1.

## Phase 3 — Post everywhere

`/admin/post`: pick photos (from his phone camera roll, or the job photo library), write one caption, and tap **Post**. Then:

- **Auto (by API):** Instagram, Facebook Page (same Meta app), Google Business Profile.
- **Assisted (checklist cards):** Nextdoor, Houzz, Yelp, Angi. Each card shows the text already trimmed for that site, plus **Copy text**, **Save photos** and **Open [site]** buttons. Pete taps "Posted ✓" when he's done. None of these four offer a public posting API, and scripting their pages breaks their terms and puts his reviews at risk, so we don't. If Nextdoor approves us for its partner publishing API, its card switches to auto without a redesign.

Code shape: a `Channel` adapter per site (`limits`, `format()`, optional `publish()`, `composeUrl`). The core logic stays free of any framework. Photos go to Vercel Blob (public URLs, which both APIs need), converted to JPEG with `sharp`, which is already a dependency.

Bonus: "**Also add to my website portfolio**" checkbox, which writes a draft project page from the same photos and caption. That's one post, everywhere, including his own site, which helps SEO.

**Start now (slow approvals):** Meta Business app with Aaron + Pete as admins (no App Review needed while only admins use it); GBP API access request form.

## Goodies for the $1,000 (ranked by "makes the phone ring")

1. **Review asker.** When a lead is marked Won, one tap texts or emails the customer: "Thanks for choosing Haka — would you leave us a quick Google review?" with his direct review link. Reviews drive the map pack, and the map pack drives calls. Cheapest big win.
2. **Text alert for new leads.** Twilio, about $1/month plus pennies per message. Pete's phone buzzes with "New lead: Jen, Highlands Ranch, deck ~400sqft — tap to call". Old-school guys answer texts, not dashboards.
3. **Monday morning text or email.** "Last week: 9 calls, 4 forms, 2 jobs won ($21k). Busiest: Tuesday. Best source: Google Maps." Three lines, and it means he rarely needs to open the admin.
4. **Job photo drop.** From the job site, Pete snaps photos and sends them to a page that files them under the job. It feeds the poster and the portfolio. Contractors always say they'll "get photos later".
5. **"Slow week" button.** One tap raises the Google Ads daily budget by a set amount for 7 days, then puts it back. Needs the Ads API; build last, and only if he likes ads.
6. **Missed-lead safety net.** The Phase 0 database itself: no lead is ever only in a log line again.

Skipped on purpose: a CRM with pipelines, quotes or invoices (he has a way of doing that); lots of charts; anything that needs him to type much.

## Order and rough effort (fits December)

| # | What | Effort | Pete sees |
|---|---|---|---|
| 0 | DB, login, every lead saved | 1 day | nothing yet, but safe |
| 1 | Leads screen + status + Won $ | 1.5 days | **the admin, on his phone** |
| G1 | Text alert + review asker | 1 day | phone buzzes; reviews ask themselves |
| 2 | Three tiles + sparklines (GA4, GSC, our calls) | 1.5 days | "is it working?" |
| 3 | Poster: IG + FB auto, 4 assisted cards | 2 days | post once |
| 3b | Google Business posts + GBP metrics | 0.5 day | after Google approves |
| G3 | Monday summary | 0.5 day | weekly text |
| 2b | Ads spend (Ads Script → ingest) | 0.5 day | ad $ vs won $ |
| G4–5 | Photo drop, slow-week button | if time | — |

Ship each row as its own deploy, so Pete has something new every few days. That's good for the relationship, and he can tell us what he actually uses.

## Decisions for Aaron

1. ~~Neon or Supabase?~~ Supabase (30 Nov).
2. Text alerts through Twilio (about $1–3/month on Pete's or your card)?
3. Which email(s) can sign in: `pete@hakadecks.com` plus yours?
4. Will Pete do a 15-minute call to grant access to Meta, Google Business Profile, Search Console and Ads, and set up the email forward?

## Things to verify before building (don't trust this plan's memory)

- Next 16 auth/`proxy.ts` conventions in `node_modules/next/dist/docs`.
- Current Instagram Graph API version and the daily publish cap.
- GBP API access process and the Performance API metric names.
- Whether Nextdoor's partner publishing program accepts small agencies right now.
- Resend Inbound availability on the current plan.
