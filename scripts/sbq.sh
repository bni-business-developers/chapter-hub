#!/bin/bash
# Run SQL against chapter-hub via the Supabase Management API. Token comes from the macOS Keychain (build-time only).
# Usage: sbq.sh file.sql   or   echo "select 1" | sbq.sh -
REF=powkssnbucaewkjjnvlk
T=$(security find-generic-password -a bni -s bni-supabase-access-token -w) || { echo "no token"; exit 1; }
SQL=$( [ "$1" = "-" ] && cat || cat "$1" )
/usr/bin/python3 -c 'import json,sys;print(json.dumps({"query":sys.stdin.read()}))' <<<"$SQL" |
curl -s -X POST "https://api.supabase.com/v1/projects/$REF/database/query" -H "Authorization: Bearer $T" -H "Content-Type: application/json" --data-binary @-
echo
