# Barakah Family Ledger Architecture

How Barakah Family Ledger fits together: the website (`apps/barakah-web`, a Vite app with Node API handlers), the iPhone app (`apps/barakah-ios`), Postgres (PGlite in memory for local runs and tests), and the assistant. The site runs on Google Cloud Run at barakah.mohammedsufyan.com, with Neon Postgres and secrets in Google Secret Manager.

Related: [CI.md](./CI.md) · [Hosting](../apps/barakah-web/HOSTING.md) · [README](../README.md)

---

## System overview

```mermaid
flowchart TB
  subgraph Client["What people use"]
    UI["🌐 Website<br/>Daily · Wallets · Budget · Family · Zakat"]:::teal
    IOS["📱 iPhone app<br/>the same pages · widgets · Siri · Face ID"]:::teal
    Asst["💬 Assistant<br/>type · talk · live call"]:::teal
    Console["🏛️ App console<br/>website and iPhone"]:::amber
  end
  subgraph Edge["Cloud Run: server.js and api/"]
    Auth["🔑 Sign-in<br/>password · code · passkeys · invites"]:::blue
    Ledger["📒 Money<br/>Family · Daily · zakat · exports"]:::blue
    Ask["🧠 /api/assistant/*<br/>answers, and cards to confirm"]:::blue
    ConsoleAPI["🛠️ /api/console/*<br/>its own sign-in"]:::amber
  end
  subgraph Data["Neon Postgres"]
    PG[("🔏 Sealed records<br/>row rules for each household")]:::purple
  end
  subgraph External["Outside services"]
    AI["xAI Grok · Anthropic Claude"]:::coral
    Mail["Resend or Gmail"]:::coral
    CF["Cloudflare Turnstile"]:::coral
    Alerts["Sentry · Slack"]:::coral
  end
  UI --> Auth
  UI --> Ledger
  IOS --> Auth
  IOS --> Ledger
  Asst --> Ask
  Console --> ConsoleAPI
  Auth --> PG
  Ledger --> PG
  Ask --> PG
  ConsoleAPI --> PG
  Ask -.-> AI
  Auth -.-> Mail
  Auth -.-> CF
  Edge -.->|problems only| Alerts
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
  style Client fill:#14746F22,stroke:#14746F
  style Edge fill:#2F6FB022,stroke:#2F6FB0
  style Data fill:#7656B522,stroke:#7656B5
  style External fill:#B84A3322,stroke:#B84A33
```

## Product surfaces

| Surface | Responsibility |
|---------|----------------|
| Home page `/` | Short: six tiles, sign in, request access |
| `/how-it-works` | Every feature with its steps beside a clip or picture of the iPhone app, how data is protected, questions. No clips of the website |
| Daily | Each person's own transactions: add now or schedule, repeats, receipts, import and export, sharing with the household. Its totals go into Family by themselves (`lib/dailySync.js`) |
| Wallets · Budget | Spending, cash, savings, investments, retirement, children and debt wallets per country; monthly budgets |
| Family | The yearly ledger for up to 12 countries: income, expenses and investments from Daily, fixed costs as a guide, the year's exchange rates, year over year |
| Zakat | Assets, metals, nisab (Hanafi or rounded), Islamic date, due, given and left; giving goal |
| App console (website and iPhone) | App owner: households, start links, requests, features and limits, the assistant's AI settings, health, log. No money, except yearly totals while a household's owner allows it |
| Settings | Profile, sign-in and security, devices, notifications, reports and backup, ways back in |
| For the owner | People and invites, assistant access within the App owner's limits, shared files, chats, alerts and sign-in activity, help from the App owner |
| Assistant | Type, Talk or a live call; cards to confirm; Talk to the owner (Editors and Viewers) |
| Export | PDF, Excel, CSV, share card |

## Assistant stack

| Layer | Path | Role |
|-------|------|------|
| Widget UI | `src/assistant/` | Panel, voice stage, captions, Confirm cards, Mermaid mount |
| Reply formatter | `src/assistant/formatReply.js` | Escaped rich text, literal contacts, fenced Mermaid |
| Client | `src/cloud.js` (+ helpers) | Cookie session calls to `/api/assistant/*` |
| Ask / voice | `lib/assistant/ask.js`, `voiceTurn.js`, realtime helpers | Grounded answers, STT→answer→TTS, S2S tools |
| Privacy | `lib/assistant/llmPrivacy.js` | Redact personal details and cloak amounts before Grok or Claude |
| Policy | `lib/assistant/policy.js` | What each role may do, limits, `siteLockdownBanner` |
| Daily | `lib/assistant/daily.js` | Answers about a person's own Daily on the server; its contents go to no AI service |
| Live agent | `lib/assistant/liveSessions.js` | Escalate (viewers/editors), owner reply |

### Modes

```mermaid
flowchart LR
  Text["⌨️ Type"]:::teal --> AskAPI["/api/assistant/ask"]:::blue
  PTT["🎙️ Talk"]:::teal --> Voice["/api/assistant/voice/turn"]:::blue
  Live["📞 Live call"]:::teal --> RT["realtime session<br/>and its tools"]:::blue
  AskAPI --> Facts["📒 Ledger facts"]:::purple
  Voice --> Facts
  RT --> Facts
  Facts --> Reply["✅ Answer, chart<br/>or a card to confirm"]:::green
  Facts -.->|"optional, amounts hidden"| LLM["Grok or Claude"]:::coral
  LLM -.-> Reply
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

- **Spoken audio** may flatten markdown for TTS; **captions and transcript** keep full rich text + diagrams.
- **Talk to owner** defaults off for owners (`escalate: false`); on for editors/viewers.
- **Pause** (incident or maintenance) is set by the App owner on the console's Assistant page. It shows a banner to everyone and stops the assistant.

### Writes

```mermaid
flowchart LR
  I["💬 You ask for<br/>a change"]:::teal --> D["🃏 A card shows<br/>exactly what"]:::amber
  D -->|Confirm| P["🛂 Your role is<br/>checked again"]:::blue
  P --> S["📒 Saved"]:::green
  S --> L["📜 Written in<br/>Activity"]:::purple
  D -->|Cancel| X["Nothing<br/>changes"]:::coral
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

A request becomes a card, the card waits for Confirm, the person's role is checked again, then the ledger's own code saves it and Activity records it. Destructive owner ops require typed `RESET` / `RESTORE` / `CONFIRM`.

## Auth & security boundary

### Signing in

```mermaid
flowchart TB
  Start["Open Barakah"]:::teal --> How{"How?"}:::amber
  How -->|Password| Bot["🤖 Turnstile and limits"]:::blue
  Bot --> Pw["🔑 Password checked"]:::blue
  Pw --> Has{"Authenticator on?"}:::amber
  Has -->|Yes| Code["🔢 Code, or a backup code"]:::blue
  Has -->|No| In
  How -->|Passkey| Dev["👆 The device checks<br/>face, fingerprint or lock"]:::purple
  Dev --> Sig["✍️ Answers one question,<br/>once, within 5 minutes"]:::purple
  Code --> In["✅ Session for 7 days<br/>HttpOnly · Secure · SameSite"]:::green
  Sig --> In
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

### The App owner and a household's money

```mermaid
sequenceDiagram
  autonumber
  actor O as Household's owner
  participant B as Barakah
  actor A as App owner
  A->>B: Signs in to the console (15 minutes)
  B-->>A: Households, people, health. Money is locked
  O->>B: Allows yearly totals for 1 hour, 1 day or 7 days
  B-->>O: A banner shows until it ends
  A->>B: Opens the household
  B-->>A: Yearly totals only
  B->>B: Logs the look, for both to see
  O->>B: Stop now, or the time runs out
  B-->>A: Locked again
```

### In detail

- **Household sign-in:** email and password, session cookie `fl_session` for 7 days. An authenticator is required for the Owner on the live site and optional for others.
- **Passkeys** (`lib/passkeys.js`, `api/auth/passkeys/`): the server asks a random question that lasts 5 minutes and works once, kept only as a hash. A device answers it after checking the person's face, fingerprint or screen lock, so a passkey counts as both steps and no code is asked for. The address it must answer for comes from `APP_ORIGIN`, never from the request. Adding or removing one asks for the password, and a code where there is one, and the member is told by email and in Activity. Signing out everywhere and changing the password leave passkeys in place, and the person is told how many they still have. Setting a new password from a "Forgot password" link, or resetting someone's authenticator, removes theirs, together with any being added at that moment. The App console does not take them. The iPhone app asks through `/passkey-app.html`, a page of the site that signs only its own version of the question (`src/passkeys/appRequest.js`). The server makes a question that fits it only for a known device (`lib/knownDevice.js`), and only for the member who signed in there. So another app that opens the page gets an answer that signs it in nowhere, and the server's one-time token never leaves the app. The page adds a passkey only for a request that carries the server's own mark, checked at `/api/auth/passkeys/app-page`.
- **Known devices** (`lib/knownDevice.js`): a device that has signed in before is not held back by the limit on one account's tries, so nobody can lock a person out by guessing. It keeps a small limit of its own, and the limit for each visitor still applies. A new password or signing out everywhere forgets it.
- **App console:** separate cookie `fl_app`, own password, own authenticator with recovery codes, 15-minute sign-ins. Until its own authenticator is set up it takes the founding owner's household codes. A device that has signed in to the console before (cookie `fl_app_device`, `lib/consoleDevice.js`) is not held back by the sign-in limit all callers share, so a stranger cannot use that limit up to keep the App owner out; every other limit still applies. A new console authenticator forgets all such devices. The iPhone keeps `fl_app` in memory only and signs out when the app is left, except on the page that sets up the authenticator: 3 minutes away are allowed there, and coming back asks for the phone's owner. The authenticator's key, recovery codes and start links are never stored on the phone, and its Copy buttons stay on that phone and clear after 10 minutes.
- **Household rows:** each query runs as the limited role `barakah_app` with the household set, and Postgres row rules enforce it. Tables read before sign-in have a softer rule. `household_members`, `households`, `push_subscriptions` and the app's own tables have none; `tests/householdRowsEverywhere.test.js` lists each with its reason. The server's own database login is not bound by these rules.
- **Guessing:** 60 code tries in 15 minutes for one visitor, and 100 a day for one person, whatever address they come from. While signed in, 20 wrong passwords in 15 minutes stop further tries for that person; each is recorded, and 6 send an alert. Codes have the same kind of limit: 10 wrong ones in 15 minutes, and the 100 a day.
- **Backup codes** hold 80 random bits, are stored only as hashes and work once. They are read with or without their dashes. Shorter codes made earlier still work until new ones are made.
- **Handing over a household** ends every shared link its former owner sent.
- **Changes:** refused from other sites, and rate-limited. Rate-limit names are keyed fingerprints. Every 429 answer has `Retry-After`. If the database cannot be reached, the answer is 503, not "too many tries".
- AI keys never reach the browser.
- Document CSP allows `api.x.ai` / media as needed for voice; reply HTML is escaped before Mermaid SVG mount.

## Data

### How a record is sealed

```mermaid
flowchart LR
  R["📒 A record"]:::teal --> E["AES-256-GCM<br/>with a new key"]:::blue
  K["🎲 New key for<br/>this record"]:::amber --> E
  K --> W["ML-KEM-1024<br/>wraps the key"]:::purple
  M["🗝️ Server's key<br/>in Secret Manager"]:::coral --> W
  E --> DB[("🗄️ Postgres keeps<br/>only sealed data")]:::green
  W --> DB
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

### How Daily becomes Family

```mermaid
flowchart LR
  T["🧾 Daily<br/>each person's own"]:::teal --> S{"Sent to<br/>Family?"}:::amber
  S -->|Totals only| F["👨‍👩‍👧 Family<br/>income · expenses · investments"]:::blue
  F --> Z["🌙 Zakat"]:::purple
  F --> X["📄 Reports"]:::green
  S -->|Notes and receipts| N["🔒 Stay private"]:::coral
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

### Tables

| Store | Purpose |
|-------|---------|
| `household_ledger` | Family: years, transactions, rates, zakat. Sealed |
| `daily_books`, `daily_receipts` | Each person's Daily and its receipts. Sealed |
| `households`, `household_members`, `household_invites`, `access_requests` | Households and people. Names of people, emails and join reasons are sealed; an email is found by a keyed fingerprint. Household names, roles and dates are not sealed |
| `passkeys`, `passkey_challenges` | Each member's passkeys: public key, name and device kind are sealed; a hash finds one, and its counter and dates are not sealed. Questions waiting for an answer |
| `secure_shares`, `secure_share_people` | Shared files, locked in the browser before upload; title and emails sealed |
| `household_settings` | Assistant settings and the App owner's limits. Not sealed |
| Assistant tables | Waiting cards, chats and the audit words are sealed; counts are not |
| `app_owners`, `console_devices`, `app_starts`, the console's log | The App owner's sign-in and remembered devices, start links and what was done |

Sealing is `lib/dataCrypto.js` and the list of sealed columns is `lib/vault.js`. One server key opens every household; an owner's recovery key is a second way in for their own.

## Layout map

```text
apps/barakah-web/
  api/           HTTP handlers
  lib/           Server helpers (assistant, auth, mail…)
  src/           SPA + assistant widget + styles
  migrations/    SQL
  tests/         Vitest
  e2e/           Playwright
  scripts/       Migrations, moving personal details, icons, the iPhone's shared code
  docs/          Which test covers which address
```
