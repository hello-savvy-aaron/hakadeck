# Handoff: Haka Decks admin (as of 2026-12-10)

## Setup
- Repo: `/Users/aaron/dev/haka/web` (GitHub `hello-savvy-aaron/hakadeck`), Next.js 16 (`proxy.ts`, not middleware).
- Hosting: Vercel project `aa-rons-projects-c0936bb5/hakadecks`. **We deploy to production only, never preview:** `vercel deploy --prod --yes` (www.hakadecks.com).
- Branches: `main` is at 260d939, with admin v1 merged in (PR #3, fast-forwarded by hand).
- Database: Supabase project `haka-admin` (Hello Savvy Pro org, Micro). It connects through the shared IPv4 pooler `aws-1-us-east-2.pooler.supabase.com:6543`, user `postgres.xboagjflbyvdnisgkshu`. The `postgres` client uses `prepare:false` and ssl require. The dedicated pooler is IPv6-only, so don't use it.
- Email: Resend, sending as `Haka Decks <contact@hakadecks.com>`.
- Production env vars set: `DATABASE_URL`, `ADMIN_EMAILS`, `RESEND_API_KEY`, `RESEND_FROM`, `CRON_SECRET`. None of the Google vars are set yet.
- `ADMIN_EMAILS`: aaron@hellosavvy.design, aaroncasserole@gmail.com, pete@hakadecks.com, pete@hakaconstruction.com.

## Admin v1 (live)
- Sign-in by email code, magic link or passkey. Sessions use a 90-day `haka_admin` cookie. Codes and tokens are stored hashed.
- Key files:
  - `lib/admin/auth.ts`, `lib/admin/db.ts`
  - `app/api/admin/auth/{code,verify}/route.ts`
  - `components/admin/login-form.tsx`
  - `proxy.ts`
  - `db/schema.sql` (already applied)
  - `docs/ADMIN-PLAN.md`
- Keepalive cron: `/api/admin/cron/keepalive`, protected by `CRON_SECRET`.

## Open issues
1. **Login button stuck on "Sending…" / no email arrives.**
   - The server side works:
     - a POST with curl returns 200 in under a second
     - an `admin_codes` row gets written
     - Resend shows the email as delivered to aaron@hellosavvy.design
   - Suspect the browser side (ad blocker or cache) or the email landing in spam.
   - Next steps:
     - try a private window
     - read the request in DevTools → Network
     - check spam folders
     - read through `login-form.tsx` for a promise that never resolves
2. An empty Supabase org "Haka" (bamdahvnxwwxfmpwaqnh) was created by mistake and can be deleted.

## Next feature: `/admin` dashboard (approved in principle, not started)
Three charts on a weekly axis, to see how the sources line up:
1. **Google Search Console** clicks and impressions, with about 16 months of history.
2. **"Vercel" traffic.** Vercel Web Analytics has no API to read data from, so GA4 visitors stand in for it, with a link out to the Vercel dashboard.
3. **Our own beacon**, ported in slim form from Peabody:
   - Source files: `/Users/aaron/dev/peabody/packages/ui/VisitBeacon.tsx`, `packages/lib/visits/*`, `app/api/visit/route.ts`.
   - Keep Peabody's behaviour: 4 KB cap, rate limit, country and device class only, an anonymous visitor-id cookie, and 204 for GPC or bot requests.

Build plan (on a new branch off main):
- Add a `metrics_daily` table to `db/schema.sql`, plus a beacon visits table.
- `lib/google/`: Search Console and GA4 clients using a service-account JWT signed with `node:crypto`. The existing pattern is in `scripts/analytics-pull.mjs`.
- A nightly cron route that fills `metrics_daily`, protected by `CRON_SECRET`.
- The beacon route and component.
- `/admin` dashboard page.

Before the Google charts can work, the user needs to:
- add the service-account key JSON and the GA4 property ID to Vercel production
  - local copies: `~/.config/haka/ga4-key.json` and `~/.config/haka/ga4-property`
- add the service-account email as a user on the Search Console property

## Rules
- Never paste secrets in chat (DB password, `CRON_SECRET`, codes).
- Never commit `.env*.local`.
- Push or merge only when asked.
