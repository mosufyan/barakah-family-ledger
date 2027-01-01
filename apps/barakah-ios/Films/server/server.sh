#!/bin/bash
# The films' own server: the built website and its API on this Mac, in memory, with stand-ins for mail,
# speech and push. A made-up family only; nothing leaves this machine.
#   FILM_PORT=3029 FILM_MAIL=<mail log> bash server.sh
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); P=$FILM_PORT
node "$here/fakes.mjs" & fakes=$!
trap 'kill $fakes 2>/dev/null' EXIT
# FILM_WEB: another copy of the website, since Vite allows one server per folder (light and dark at once).
cd "${FILM_WEB:-$here/../../../barakah-web}"
# No real service is reached: each of these is set to nothing.
for name in XAI_API_KEY ANTHROPIC_API_KEY TURNSTILE_SITE_KEY TURNSTILE_SECRET_KEY SENTRY_DSN SLACK_ALERT_WEBHOOK_URL CURSOR_APP_ID; do export "$name="; done
env DATABASE_URL= RESEND_API_KEY= GMAIL_USER= GMAIL_APP_PASSWORD= SMTP_HOST=127.0.0.1 SMTP_PORT=$((P + 3)) SMTP_USER=barakah@example.test SMTP_PASS=local-stand-in-only \
  GROK_API_KEY=e2e-only-not-a-secret GROK_API_BASE_URL=http://127.0.0.1:$((P + 1)) GROK_API_BASE=http://127.0.0.1:$((P + 1)) PUSH_TEST_GATEWAY=http://127.0.0.1:$((P + 2)) \
  NODE_ENV=development \
  APP_ORIGIN=http://127.0.0.1:$P OWNER_NOTIFY_EMAIL=amina@example.test E2E_PORT=$P \
  node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$P" --strictPort & server=$!
trap 'kill $fakes $server 2>/dev/null' EXIT
wait $server
