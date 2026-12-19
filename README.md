# BNI Business Developers – Chapter Hub

The chapter's own platform, owned by hello@bnibusinessdevelopers.com.au (GitHub `bni-business-developers`, Supabase project `chapter-hub`, Sydney).
Modules: Visitor Host (live), lead gen, reports, chapter admin (planned).

- `app/` – the dashboard (static site, GitHub Pages). Sign-in by 6-digit code emailed from hello@. No passwords.
- `supabase/` – database (every table locked with Row Level Security to listed coordinators), the `portal_state` data function, and the `send-email` login-code function.
- No guest data, keys or passwords are in this repository. Data lives in Supabase; secrets live in Supabase secrets.

## Handover
1. Add the new coordinator's email (owner adds it in Supabase `coordinators` + Auth users; Settings screen coming).
2. Owners: give access to hello@ (Adam Kouwatli manages M365), then add them as owner on GitHub and Supabase.
3. Swap the BNI Connect login used by the scheduled jobs to the new Visitor Host's.
4. Remove the previous owner's access.

## Status (20/12/2026)
Live data + sign-in working. Approve records approvals; **sending from hello@ is not switched on yet**. Scheduled jobs still run on Jose's Mac (moving to the cloud next).
