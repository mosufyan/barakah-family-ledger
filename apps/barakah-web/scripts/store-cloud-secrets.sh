#!/usr/bin/env bash
# Stores Barakah's secrets in Google Secret Manager as one entry ("barakah-env").
# Run it yourself in Terminal.
#
# It reads the values from .env in this folder (git-ignored), and asks for any that
# are missing there without showing what you paste. It never prints a value. Once it
# says Done, delete .env: Secret Manager is the one place the live keys belong.
set -euo pipefail

PROJECT="barakah-family-ledger"
SECRET="barakah-env"
cd "$(dirname "$0")/.."
ENV_FILE="${BARAKAH_ENV_FILE:-.env}"

# From where each one comes from (Cloudflare, Resend, Sentry and so on). See .env.example.
NAMES=(
  TURNSTILE_SITE_KEY TURNSTILE_SECRET_KEY
  OWNER_NOTIFY_EMAIL BOOTSTRAP_OWNER_EMAIL
  RESEND_API_KEY RESEND_FROM_EMAIL NOTIFY_FROM_EMAIL
  GMAIL_USER GMAIL_APP_PASSWORD
  GROK_API_KEY ANTHROPIC_API_KEY
  SENTRY_DSN SLACK_ALERT_WEBHOOK_URL
)
# Never taken from .env: the keys come from Secret Manager, the database from .env.local.
MANAGED=(DATA_ENCRYPTION_KEY TOTP_ENCRYPTION_KEY DATABASE_URL DATABASE_URL_UNPOOLED APP_ORIGIN)

if [[ ! -f .env.local ]]; then
  echo "No .env.local here. Link Neon first (neon init)." >&2
  exit 1
fi

# Reads KEY=VALUE lines as text. The file is never run as a script.
read_env() {
  python3 -I - "$ENV_FILE" "$@" <<'PY'
import sys
path, mode, *names = sys.argv[1:]
values = {}
for raw in open(path, encoding="utf-8"):
    line = raw.strip()
    if not line or line.startswith("#") or "=" not in line:
        continue
    key, value = line.split("=", 1)
    key = key.strip().removeprefix("export ").strip()
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        value = value[1:-1]
    if value:
        values[key] = value
if mode == "has":
    print(" ".join(n for n in names if n in values))
elif mode == "other":
    known = set(names)
    print(" ".join(sorted(k for k in values if k not in known)))
PY
}

FROM_FILE=" "
if [[ -f "$ENV_FILE" ]]; then
  # Only you may read it: no access for other accounts on this Mac.
  mode="$(stat -f %Lp "$ENV_FILE" 2>/dev/null || stat -c %a "$ENV_FILE")"
  if [[ "${mode: -2}" != "00" ]]; then
    echo "$ENV_FILE can be read by other accounts on this Mac. Run this, then try again:" >&2
    echo "  chmod 600 $(pwd)/$ENV_FILE" >&2
    exit 1
  fi
  FROM_FILE=" $(read_env has "${NAMES[@]}") "
  other="$(read_env other "${NAMES[@]}")"
  for name in $other; do
    if [[ " ${MANAGED[*]} " == *" $name "* ]]; then
      echo "  Leaving out ${name} from ${ENV_FILE}: it comes from Secret Manager or .env.local."
    else
      echo "  Leaving out ${name} from ${ENV_FILE}: it is not one of the settings this stores."
    fi
  done
  echo "Read from ${ENV_FILE}: $(echo $FROM_FILE | wc -w | tr -d ' ') of ${#NAMES[@]} settings."
else
  echo "No ${ENV_FILE} here, so each value is asked for."
fi

ASKED=()
for name in "${NAMES[@]}"; do
  [[ "$FROM_FILE" == *" $name "* ]] && continue
  if [[ ${#ASKED[@]} -eq 0 ]]; then
    echo
    echo "Paste each missing value, then press Return. Nothing shows as you paste."
    echo "Press Return on an empty line to leave one out."
  fi
  read -rs -p "  ${name}: " value
  echo
  export "BK_${name}=${value}"
  ASKED+=("$name")
done

# The new server's own keys, made in Secret Manager for the move. They never show here.
BK_DATA_ENCRYPTION_KEY="$(gcloud secrets versions access latest --secret=barakah-data-key --project="$PROJECT")"
BK_TOTP_ENCRYPTION_KEY="$(gcloud secrets versions access latest --secret=barakah-mfa-key --project="$PROJECT")"
export BK_DATA_ENCRYPTION_KEY BK_TOTP_ENCRYPTION_KEY
for name in BK_DATA_ENCRYPTION_KEY BK_TOTP_ENCRYPTION_KEY; do
  if [[ ! "${!name}" =~ ^[0-9a-f]{64}$ ]]; then
    echo "${name#BK_} in Secret Manager is not a 64-character key. Stopping." >&2
    exit 1
  fi
done

bundle() {
  BK_ENV_FILE="$ENV_FILE" python3 -I - "${NAMES[@]}" <<'PY'
import json, os, sys
names = sys.argv[1:]
from_file = {}
path = os.environ["BK_ENV_FILE"]
if os.path.exists(path):
    for raw in open(path, encoding="utf-8"):
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip().removeprefix("export ").strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if key in names and value:
            from_file[key] = value
out = {}
for name in names:
    value = from_file.get(name) or os.environ.get("BK_" + name, "").strip()
    if value:
        out[name] = value
missing = [n for n in ("TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "RESEND_API_KEY") if n not in out]
if missing:
    sys.exit("The live site cannot work without " + ", ".join(missing) + ". Nothing was stored.")
if "GROK_API_KEY" not in out and "ANTHROPIC_API_KEY" not in out:
    print("Note: no GROK_API_KEY or ANTHROPIC_API_KEY, so the assistant stays off.", file=sys.stderr)
for name in ("DATA_ENCRYPTION_KEY", "TOTP_ENCRYPTION_KEY"):
    out[name] = os.environ["BK_" + name]
# Neon's addresses from .env.local, set to always check Neon's certificate.
for raw in open(".env.local", encoding="utf-8"):
    line = raw.strip()
    if "=" not in line or line.startswith("#"):
        continue
    key, value = line.split("=", 1)
    if key in ("DATABASE_URL", "DATABASE_URL_UNPOOLED"):
        value = value.strip().strip('"').strip("'")
        value = value.replace("sslmode=require", "sslmode=verify-full")
        if "sslmode=" not in value:
            value += ("&" if "?" in value else "?") + "sslmode=verify-full"
        out[key] = value
if "DATABASE_URL" not in out:
    sys.exit("DATABASE_URL is missing from .env.local. Nothing was stored.")
out["APP_ORIGIN"] = "https://barakah.mohammedsufyan.com"
print(json.dumps(out), end="")
print(f"Storing {len(out)} values: {', '.join(sorted(out))}", file=sys.stderr)
PY
}

# Built in full first: a problem stops here, before anything reaches Secret Manager.
PAYLOAD="$(bundle)"
if gcloud secrets describe "$SECRET" --project="$PROJECT" >/dev/null 2>&1; then
  printf '%s' "$PAYLOAD" | gcloud secrets versions add "$SECRET" --project="$PROJECT" --data-file=- >/dev/null
else
  printf '%s' "$PAYLOAD" | gcloud secrets create "$SECRET" --project="$PROJECT" --replication-policy=automatic --data-file=- >/dev/null
fi
unset PAYLOAD
for name in "${NAMES[@]}" DATA_ENCRYPTION_KEY TOTP_ENCRYPTION_KEY; do unset "BK_${name}"; done
echo "Done. Saved as a new version of ${SECRET} in ${PROJECT}."
if [[ -f "$ENV_FILE" ]]; then
  echo "Now delete ${ENV_FILE}: the keys are in Secret Manager."
fi
