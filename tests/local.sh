#!/usr/bin/env bash
# Run only with an isolated local stack started by the Supabase CLI.
set -euo pipefail
if command -v supabase >/dev/null; then vars=$(supabase status -o env); else vars=$(npx --yes supabase@3.8.0 status -o env); fi
value() { printf '%s\n' "$vars" | sed -n "s/^$1=\"\(.*\)\"$/\1/p"; }
export SUPABASE_URL="$(value API_URL)"
export SUPABASE_PUBLISHABLE_KEY="$(value ANON_KEY)"
export SUPABASE_SERVICE_ROLE_KEY="$(value SERVICE_ROLE_KEY)"
export SITE_URL=http://127.0.0.1:3103
[[ "$SUPABASE_URL" == http://127.0.0.1:* && -n "$SUPABASE_PUBLISHABLE_KEY" && -n "$SUPABASE_SERVICE_ROLE_KEY" ]] || exit 1
export LOCAL_INTEGRATION=1
node_modules/.bin/next dev --hostname 127.0.0.1 -p 3103 &
server=$!
trap 'kill "$server"' EXIT
for attempt in {1..25}; do
  kill -0 "$server" || exit 1
  if curl --silent --fail "$SITE_URL/admin/login" >/dev/null; then break; fi
  sleep 1
done
node tests/integration.mjs
