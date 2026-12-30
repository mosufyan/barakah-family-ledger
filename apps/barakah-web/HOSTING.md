# Barakah Family Ledger — hosting & household access

## Where it runs

- **Website and API:** Google Cloud Run, project `barakah-family-ledger`, service `barakah`, region
  `us-east4` (Virginia, beside the Neon database in `aws-us-east-1`, so each query is a short trip), at **https://barakah.mohammedsufyan.com** (DNS on Cloudflare, `CNAME barakah →
  ghs.googlehosted.com`, through Cloudflare's proxy). `server.js` and the `Dockerfile` run it. Cloud Run sets
  `K_SERVICE`, which turns on the live site's security rules (`lib/hosting.js`).
- **Database:** Neon Postgres, reached with full certificate checks.
- **Secrets:** Google Secret Manager. `barakah-env` holds every setting below as one secret
  (stored by `scripts/store-cloud-secrets.sh`); the site's own service account `barakah-run` can
  read it and nothing else. `barakah-data-key` and `barakah-mfa-key` keep the two encryption keys.
- **Cost:** within the Cloud Run and Neon free allowances; a $1 monthly budget alert emails the owner.

```mermaid
flowchart LR
  DNS["🌐 barakah.mohammedsufyan.com<br/>Cloudflare"]:::teal --> Run["☁️ Cloud Run<br/>us-east4"]:::blue
  Sec["🗝️ Secret Manager<br/>read by the site only"]:::coral --> Run
  Run --> DB[("🗄️ Neon Postgres<br/>us-east-1")]:::purple
  Reg["📦 Image registry"]:::amber --> Run
  UR["⏱️ UptimeRobot<br/>every 5 minutes"]:::green --> DNS
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

## Deploying

After a merge to `main`, GitHub publishes once every check passes, if the repository variable `DEPLOY_ON_MERGE` is `true` ([checks](../../docs/CI.md)). By hand, from `apps/barakah-web`:

```bash
RELEASE=$(git rev-parse --short=7 HEAD)$([ -z "$(git status --porcelain .)" ] || echo -dirty)
gcloud builds submit --project barakah-family-ledger --region us-central1 --config cloudbuild.yaml --substitutions "_RELEASE=$RELEASE" .
gcloud run deploy barakah --project barakah-family-ledger --region us-east4 --image "us-central1-docker.pkg.dev/barakah-family-ledger/barakah/site:$RELEASE"
```

Error reports from the browser and the server name the same version, `barakah-web@<commit>`. `-dirty` at the end means the build had changes that were not committed.

Database changes in `migrations/` run when the new container starts, before it answers
(`scripts/migrate.mjs` in the `Dockerfile`). The old revision is still serving people at that moment,
on the changed database.

## Who can reach it

The site is public, and the household stays **invite-only**:

- Strangers see the home page and How it works, and may **request access** (you get a notify-only email; the request is on the App console's **Requests** page).
- Only people with a valid **invite link** (14 days) can join a household. A new household starts from a **start link** (7 days) made on the App console.
- Existing members **sign in** with email + password and an authenticator code: required for a household's owner, optional for others. Or with a **passkey** they added.

Google / Apple sign-in can be re-enabled later.

## Secrets (in `barakah-env`)

| Name | Purpose |
| --- | --- |
| `OWNER_NOTIFY_EMAIL` | Where access-request emails are sent (your inbox) |
| `RESEND_API_KEY` | Option 1 — [Resend](https://resend.com) API key |
| `NOTIFY_FROM_EMAIL` or `RESEND_FROM_EMAIL` | Resend From on your verified domain; the first is used when both are set. Prefer a **bare** address: `noreply@contact.mohammedsufyan.com` (secrets UIs often strip `<angle brackets>`) |
| `GMAIL_USER` | Option 2 — Gmail address (defaults to `OWNER_NOTIFY_EMAIL`) |
| `GMAIL_APP_PASSWORD` | Option 2 — 16-character Google App Password |
| `TURNSTILE_SITE_KEY` | Cloudflare Turnstile **site** key (public; shown on login + access forms) |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile **secret** key (server-only verification) |
| `TOTP_ENCRYPTION_KEY` | AES-256 key for MFA secrets at rest — prefer `openssl rand -hex 32` (64 hex chars). Required to enable MFA on hosted. |
| `DATA_ENCRYPTION_KEY` | Long random secret (`openssl rand -hex 32`) that seals the stored records (see below). The keys for finding a person by email and for rate-limit fingerprints are made from it. Without it, `TOTP_ENCRYPTION_KEY` is used. |
| `DATA_ENCRYPTION_KEY_OLD` | Only while replacing `DATA_ENCRYPTION_KEY` — the previous value, so older records still open. |
| `APP_ORIGIN` | Public URL for invite/reset/setup links (defaults to `https://barakah.mohammedsufyan.com`). Passkeys belong to this address: if it changes, every passkey stops working and people must add new ones |
| `SENTRY_DSN` | **Server** Sentry DSN for project `barakah-web` (API 5xx / email-failure alerts via `@sentry/node`). Copy from Sentry → Project Settings → Client Keys. Browser errors use the public `barakah-web` DSN in `src/sentry.js` (override with `VITE_SENTRY_DSN` at build time if needed). |
| `SLACK_ALERT_WEBHOOK_URL` | Optional — Slack incoming webhook for the same alert events |
| `GROK_API_KEY` | **Ledger Assistant** — xAI/Grok API key (server-only; never `VITE_*`). Needed for smart answers by Grok, push-to-talk (STT/TTS), and live speech-to-speech. Without it, text assistant still answers from ledger data; voice and LLM paths stay off or return a clear “not configured” message. `XAI_API_KEY` is accepted as a fallback for voice only. When Chat LLM is on, outbound prompts redact emails/phones and cloak currency amounts before they leave this app; greetings stay local. |
| `DATABASE_URL` | Neon's pooled address (`sslmode=verify-full`). Every query runs in a transaction of its own that also sets the household and the role, so the pooler can never hand one request another's setting. Required on the live site, which refuses the in-memory PGlite fallback. |
| `DATABASE_URL_UNPOOLED` | Neon's direct address, used by the migrations. |

**Assistant Grok overrides (optional, also in `barakah-env`):**

| Name | Purpose |
| --- | --- |
| `GROK_API_BASE_URL` | API base for voice STT/TTS/S2S (default `https://api.x.ai/v1`) |
| `GROK_API_BASE` | Same for chat completions if you need a non-default host |
| `GROK_CHAT_MODEL` | Chat model id (default `grok-4.7`) |
| `ANTHROPIC_API_KEY` | Claude API key (server-only; never `VITE_*`). Optional. Lets Claude write the smart answers, or back up Grok. From the Claude Console; billed there |
| `CLAUDE_CHAT_MODEL` | Claude model when the owner has not chosen one (default `claude-opus-5-5`) |
| `GROK_STT_MODEL` | PTT transcription model (default `grok-voice-transcribe-2.0`) |
| `GROK_TTS_VOICE_ID` / `GROK_VOICE_ID` | TTS / realtime voice id (default `eve`) |
| `GROK_TTS_LANGUAGE` | TTS language tag (default `en`) |
| `GROK_VOICE_MODEL` | Live realtime / S2S model (default `grok-voice-3.0`) |
| `GROK_REALTIME_TOKEN_SECONDS` | Ephemeral realtime client-secret TTL (60–3600; default 300) |

Create a free Turnstile widget at [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) (hostname `barakah.mohammedsufyan.com`). On the **hosted / production** app, both Turnstile secrets are **required** (login and access-request fail closed with 503 if missing). Local/dev still allows the math challenge fallback when keys are unset.

**Owner PIN:** only in a copy of the site that runs without accounts. It is a lock on that device, not a server check. On the live site, what a person may do comes from their session and role.

**Health / uptime:** `GET /api/uptime` (cheap liveness) and `GET /api/health` (public database check only; counters require a signed-in owner). The App console's **Health** page shows the last checks, errors and security events, and sends a test alert. UptimeRobot asks both addresses every 5 minutes.

**Alerts** go to Sentry and Slack, where they are set up: 3 server errors or 2 failed database checks in 5 minutes, many failed sign-ins, 6 wrong passwords from a signed-in device, or a missing `barakah_app` role. A database that stops answering counts as down after 5 to 10 seconds. While it is down the count is kept in memory, so an outage still sends its one alert. An answer waits for its alert to be sent, because Cloud Run may pause the server once it has answered. Browser and server errors name the commit they came from.

## Encryption and recovery

Family, each member's Daily, receipts, assistant chats and waiting cards, profile photos, and people's names, emails and reasons for joining are encrypted by the server before they reach Postgres (AES-256-GCM, with each record's key wrapped by ML-KEM-1024). A person is found by a keyed fingerprint of their email. Shared files are locked in the browser before upload.

**Not encrypted:** household names, roles, dates, settings, the addresses notifications are sent to, and the kinds of security events. One server key opens every household, so whoever holds the server's secrets can read the data.

- **Never delete or change `TOTP_ENCRYPTION_KEY` or `DATA_ENCRYPTION_KEY` on its own.** Stored data cannot be opened without the key that wrote it. To replace `DATA_ENCRYPTION_KEY`, move the current value to `DATA_ENCRYPTION_KEY_OLD` first.
- Hosted without any key, the app refuses to read or write data (503, `data_locked`).
- Existing data is encrypted soon after the new version starts. From then on, an older version of the server cannot save over it, so **do not roll back** past migration `021_data_encryption.sql`. Save a backup before the first deploy with it.
- After deploying, the owner should make a recovery key (**Settings → If you lose access**) and keep it on paper or in a password manager. It opens the data if the server's keys are lost.
- Backups are locked with a password of at least 10 characters. Without that password nobody can open them.
- Secure sharing emails a one-time code, so it needs one of the email transports below.

**Email transports:**
1. **Resend** when `RESEND_API_KEY` is set  
2. **Gmail SMTP** when `GMAIL_APP_PASSWORD` is set  

For invites to family members, prefer Resend with a verified-domain From **or** Gmail SMTP.

Every email, with pictures: [EMAILS.md](../../docs/EMAILS.md).

Access-request emails link to the **App console**. The App owner opens **Requests** there and sends a start link or dismisses the request.

## Notifications

Members turn on alerts per device in **Settings → Notifications**. No secrets to set: the server makes its own signing keys on first use and keeps them in Postgres (`push_keys`). Replacing them turns alerts off until each device turns them on again.

- **Ledger changes** go to everyone except the person who made them, at most once every 5 minutes per editor. **Access requests** go to the founding household's owner. **Messages** go to the other side of the chat.
- Alerts never include amounts or message text.
- Signing out, "sign out all devices", a password reset, a role change or removing a member ends that device's alerts.
- iPhone and iPad need iOS 16.4 or later and the app on the Home Screen.

## Ledger Assistant

The **App owner** uses the **App console → Assistant** page: features, daily limits, languages, services and models for every household, and a pause for all of them. One household can be set apart on its own page. A **household's owner** uses **For the owner → Assistant access** to choose what each role or person may do within that. Settings are stored in Postgres; secrets stay in Secret Manager only.

Set `GROK_API_KEY` for voice and Grok answers, and `ANTHROPIC_API_KEY` for Claude answers. With both, the console chooses who answers first and whether the other steps in when it cannot. Voice always uses Grok. The console can test both without sending family data. What is in a person's own **Daily** is read on the server and never sent to either; a question spoken aloud is still sent to xAI as sound. Assistant ledger writes never apply silently: members confirm each draft in the widget. **Owner-admin** actions (backup/restore/reset, remove member, revoke all sessions) require Confirm plus an exact typed token — `RESTORE`, `RESET`, or `CONFIRM` respectively.

### Modes & replies

| Mode | In the widget |
| --- | --- |
| **Text** | Chat Q&A on grounded ledger facts (+ optional Chat LLM) |
| **Talk (push-to-talk)** | Hold mic → STT → answer → TTS; captions keep full rich text |
| **Live call** | Realtime voice with ledger tools; same formatter for captions |

Replies render **rich text** (bold, lists, code, literal emails/URLs) and **Mermaid** diagrams (pies, flowcharts, sequences). Voice captions use the **full chat frame** width. Category metrics can include a colorful pie chart.

### Talk to owner

**Talk to the owner** is for **viewers and editors** only. Their chats arrive under **For the owner → Chats with you**.

### Pausing the assistant

The App owner's pause shows a message to everyone who is signed in, in every household. The assistant and voice stop until it is switched off.

### Privacy (smart answers)

When smart answers are on, outbound prompts **redact** emails/phones/URLs/secrets and **cloak** currency amounts before they leave this app (`lib/assistant/llmPrivacy.js`). Greetings / chitchat stay local and skip Grok when possible.

## Owner setup (two-step)

First-time household creation is gated by **inbox proof** on the owner address in `OWNER_NOTIFY_EMAIL` (or `BOOTSTRAP_OWNER_EMAIL`):

1. On the public landing page, open **Create household** and click **Email me a setup link**.
2. Open the one-time link from that inbox (expires in about 2 hours).
3. Set your name + password on that page — only then is the owner account created.
4. Turn on the authenticator when asked; an owner needs it on the live site. Then make the recovery key.
5. **For the owner → People → Invites**: invite spouse as **editor**, parents as **viewer**.
6. They receive an email with the join link (also copied to your clipboard as a backup).
7. Members can use **Forgot password** on the sign-in screen; a reset link is emailed and works for 1 hour.

Knowing the owner email alone is not enough: the setup email must be received and opened.

## Security baseline

What is not protected is said plainly in the [README](../../README.md#security).

- Cookie sessions are `HttpOnly`, `SameSite=Lax`, and `Secure` on hosted / production; TTL is **7 days**.
- New password hashes use scrypt `N=32768`; older hashes still verify and are upgraded on the next successful sign-in.
- Members can enable **TOTP MFA** (QR + encrypted secret at rest) and **Sign out all devices** under Settings → Sign-in and security. A household's owner must have it on the live site.
- Members can add up to 10 **passkeys** under Settings → Sign-in and security → Passkeys. They need no setting of their own: the address comes from `APP_ORIGIN`. Tables arrive with migration `042_passkeys.sql`, which runs when a new version starts.
- The site serves `/.well-known/apple-app-site-association`, which lets the iPhone app ask for the site's passkeys itself once it is signed with a paid Apple account. Until then the app uses `/passkey-app.html`, so publish the website before the app. The file names the app's team and id. Change it if either changes.
- A device that has signed in before (`fl_device` cookie, 90 days, only its hash is stored) is not held back by the limit on one account's tries. It has 5 tries in 15 minutes and 20 a day of its own, and the limit for each visitor still applies. A new password, a reset or signing out everywhere forgets every device.
- The App console has its own password (12 characters or more), its own authenticator, 8 recovery codes and 15-minute sign-ins. Until its own authenticator is set up, it takes the founding owner's household codes.
- Postgres row rules keep each household's rows apart, under a limited role the server steps down to for each query. The server's own database login is not bound by them.
- Rate limits store keyed fingerprints, not emails or addresses. Every 429 answer has `Retry-After`. IPv6 visitors are counted by their /64 network. With the database down, requests get 503.
- If the limited role `barakah_app` is missing on the live site, requests are refused and an alert is sent, so row rules are never skipped quietly.
- Password reset for MFA accounts issues an MFA challenge — **no session until TOTP/recovery succeeds**.
- MFA enrollment is server-bound (pending cipher); enable does not trust a client-supplied secret alone.
- Mutating API routes require a matching `Origin` / `Referer` from `APP_ORIGIN` or `https://barakah.mohammedsufyan.com` (never Host / X-Forwarded-Host).
- Public access requests use a double-submit CSRF cookie plus **Turnstile** on hosted (math challenge only in local/dev).
- Login and forgot-password require Turnstile on hosted (checked before rate-limit buckets); MFA-enabled accounts need a second step after password (and after reset).
- Auth, invite, admin mutations, and authenticated **GET** ledger/members are rate-limited (durable Postgres buckets).
- Access-request challenge minting is capped per visitor and globally (each mint inserts a DB row).
- Access-request notify emails omit visitor free-text (prompt-injection hardening for AI mail readers); review details only in-app.
- On Cloud Run, rate limits use the address Google adds (the last `X-Forwarded-For` hop), never one the visitor sends. When that hop is one of Cloudflare's own addresses (`lib/cloudflare.js`), the visitor's address from `CF-Connecting-IP` is used, so people who share a Cloudflare address are counted apart. Without one, visitors get an HttpOnly `fl_rl_id` cookie so rate limits are not one shared app-wide bucket.
- Access requests are capped per visitor and per email — not by a global “8/hour for everyone” row count.
- Public access-request / forgot-password success paths pad timing and send mail asynchronously so membership is not leaked by response latency.
- Local/dev TOTP encryption without `TOTP_ENCRYPTION_KEY` uses a process-random key (never a fixed public string); hosted still requires the secret.
- Emailed one-time links use `APP_ORIGIN` or the site's own address — never client `Host` headers.
- API JSON responses send `no-store`, `nosniff`, `DENY` framing, and (on hosted) HSTS.
- Run `npm test` and `npm run lint` locally; GitHub Actions runs them on every PR that touches this app.

## Local / offline

```bash
npm install
npm test
npm run lint
npm run dev
```

Without `DATABASE_URL`, local APIs use in-memory PGlite. The live site refuses to start database access without `DATABASE_URL`. To run with local-only settings, copy `.env.example` to `.env.dev` and use `npm run dev:local`.
