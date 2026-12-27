# BNI Business Developers – Chapter Hub

The chapter's own platform, owned by hello@bnibusinessdevelopers.com.au (GitHub `bni-business-developers`, Supabase project `chapter-hub`, Sydney).
Modules: Visitor Host (live), lead gen, reports, chapter admin (planned).

- `app/` – the dashboard (static site, GitHub Pages). Sign-in by 6-digit code emailed from hello@. No passwords.
- `supabase/` – database (every table locked with Row Level Security to listed coordinators), the `portal_state` data function, the `request-code` login function and the `send-outbox` sender.
- No guest data, keys or passwords are in this repository. Data lives in Supabase; secrets live in Supabase secrets.

## Handover
1. Add the new coordinator's email (owner adds it in Supabase `coordinators` + Auth users; Settings screen coming).
2. Owners: give access to hello@ (Adam Kouwatli manages M365), then add them as owner on GitHub and Supabase.
3. Swap the BNI Connect login used by the scheduled jobs to the new Visitor Host's.
4. Remove the previous owner's access.

## Status (27/12/2026)
- Sign-in, Approve & release, follow-up ticks and Settings (add/remove people) all work against the database.
- **Sending is in TEST MODE**: Release sends every email only to the test inbox (an owner), marked [TEST]. Nobody else receives anything.
  Switching to live is a deliberate owner step in the database (`hub_settings.send_mode`), done at go-live.
- `jobs/visitor-sync.mjs` runs on GitHub Actions (9am, 1pm, 5pm Mon–Sat): pulls BNI Connect + TryBooking and queues welcomes and
  reminders in Approve & release. It never sends. Its log prints counts only, because this repository is public.
- Still on Jose's Mac: print pack, visitor spreadsheet sync, venue order, after-meeting emails, Chapter Success report.
