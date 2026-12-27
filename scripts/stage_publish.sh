#!/bin/bash
# Copies ONLY the allow-listed files into a clean folder for the public GitHub repo (bni-business-developers/chapter-hub).
# Guest data, import scripts and photos never leave this Mac / Supabase. Usage: stage_publish.sh <dest>
set -e; SRC="$(cd "$(dirname "$0")/.." && pwd)"; D="$1"; mkdir -p "$D"
FILES=(app/index.html app/app.js app/styles.css app/config.js app/assets/r2r-logo-white.png app/assets/r2r-submark.png
  supabase/001_chapter_hub.sql supabase/002_hardening.sql supabase/003_portal_state.sql supabase/004_photos.sql supabase/005_login_requests.sql supabase/006_templates.sql supabase/functions/request-code/index.ts
  supabase/007_sending.sql supabase/008_portal_state_v2.sql supabase/009_coordinator_guard.sql supabase/010_service_role_grants.sql supabase/011_job_templates.sql supabase/012_practice.sql supabase/013_buffet_late_links.sql supabase/014_sub_email.sql supabase/015_roster_duties.sql supabase/016_roster_feb_2027.sql supabase/017_invoice_request.sql
  supabase/functions/send-outbox/index.ts supabase/functions/practice/index.ts jobs/visitor-sync.mjs jobs/package.json
  supabase/functions/send-email/index.ts scripts/sbq.sh scripts/stage_publish.sh README.md)
for f in "${FILES[@]}"; do mkdir -p "$D/$(dirname "$f")"; cp "$SRC/$f" "$D/$f"; done
mkdir -p "$D/.github/workflows"; cp "$SRC/deploy/pages.yml" "$D/.github/workflows/pages.yml"; cp "$SRC/deploy/visitor-sync.yml" "$D/.github/workflows/visitor-sync.yml"
printf '.DS_Store\n.env\napp/data/\nsupabase/.temp/\njobs/node_modules/\n' > "$D/.gitignore"
# safety net: refuse if anything looks like a secret or a guest email
if grep -r -n -E "sbp_[A-Za-z0-9]{20}|eyJhbGciOi[A-Za-z0-9._-]{20,}\.[A-Za-z0-9_-]{20,}service_role" "$D" --exclude-dir=.git; then echo "SECRET FOUND - aborting"; exit 1; fi
grep -r -h -o -i -E "[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}" "$D" --exclude-dir=.git | sort -u | grep -v -E "^(hello@bnibusinessdevelopers.com.au|you@business.com.au)$" && { echo "UNEXPECTED EMAIL - aborting"; exit 1; } || true
echo "staged ${#FILES[@]} files to $D"
