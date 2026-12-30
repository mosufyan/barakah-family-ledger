<p align="center">
  <img src="./docs/assets/brand-mark.png" width="96" height="96" alt="Barakah Family Ledger logo: a lattice window with the sun rising behind it" />
</p>

<h1 align="center">Barakah Family Ledger</h1>

<p align="center">
  <strong>Household money across countries, kept private to your family</strong><br/>
  Everyday spending · wallets and budgets · the yearly ledger · zakat and giving · an assistant you can talk to
</p>

<p align="center">
  <a href="./docs/ARCHITECTURE.md">Architecture</a>
  ·
  <a href="./apps/barakah-web/HOSTING.md">Hosting</a>
  ·
  <a href="./docs/CI.md">Checks</a>
  ·
  <a href="./apps/barakah-ios/README.md">iPhone app</a>
</p>

Barakah is invite-only: there is no public sign-up. Other households cannot see a family's money. The App owner's console shows none of it, except yearly totals while the household's owner allows it. See [Security](#security) for the limits of that.

## What it does

| | |
|---|---|
| **Daily** | Income, expenses and transfers as they happen. Add now or schedule for later, repeat on any rhythm, attach receipts. |
| **Wallets** | Spending, cash, savings, investments, retirement, children and debt wallets per country, with net worth in one currency. |
| **Budget** | Monthly budgets by section, with what is left as the month goes. |
| **Family** | The family's yearly ledger for up to 12 countries: income, expenses, savings and investments, with exchange rates for the year. |
| **Zakat** | What you own, the nisab (Hanafi or rounded weights), a lunar year or an Islamic date, what is due, what is given and what is left. |
| **Giving** | A monthly giving goal with progress. |
| **Assistant** | Ask in words or by voice. Changes are shown as a card first and only happen when you confirm. |
| **Households** | Owners invite family with roles. The App owner runs the service from the App console, on the website or the iPhone, and decides which features each household gets. |
| **iPhone app** | The same features in a native app, with widgets, Siri and Face ID. |

## How it fits together

```mermaid
flowchart LR
  subgraph People["Your family"]
    Web["🌐 Website"]:::teal
    Phone["📱 iPhone app<br/>widgets · Siri · Face ID"]:::teal
  end
  subgraph Server["Google Cloud Run"]
    API["🔐 Barakah's server<br/>checks who you are,<br/>seals every record"]:::blue
  end
  subgraph Store["Neon Postgres"]
    DB[("🗄️ Sealed records<br/>one household at a time")]:::purple
  end
  subgraph Outside["Only when needed"]
    AI["💬 Grok or Claude<br/>typed amounts hidden"]:::amber
    Mail["✉️ Email"]:::coral
  end
  Web --> API
  Phone --> API
  API --> DB
  API -.-> AI
  API -.-> Mail
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
  style People fill:#14746F22,stroke:#14746F
  style Server fill:#2F6FB022,stroke:#2F6FB0
  style Store fill:#7656B522,stroke:#7656B5
  style Outside fill:#B7791F22,stroke:#B7791F
```

More diagrams are in [Architecture](./docs/ARCHITECTURE.md).

## Security

```mermaid
flowchart LR
  A["🚪 Sign in<br/>password + code,<br/>or a passkey"]:::teal --> B["🛂 Every request<br/>session, role,<br/>same site, limits"]:::blue
  B --> C["🏠 One household<br/>query limit +<br/>database row rules"]:::green
  C --> D["🔏 Sealed record<br/>AES-256-GCM +<br/>ML-KEM-1024"]:::purple
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

What is protected:

- **Encrypted at rest:** Family, Daily, receipts, chats, photos, waiting assistant cards, and people's names and emails are sealed with AES-256-GCM. Each record's key is wrapped with ML-KEM-1024, a post-quantum algorithm. Emails are looked up by a keyed fingerprint.
- **Sign-in:** a password, plus an authenticator code that the household's owner must have. Cloudflare Turnstile slows bots, and rate limits are kept in the database under keyed fingerprints. A device you have signed in on before is not locked out when someone else guesses at your password.
- **Passkeys:** anyone can add up to 10 and sign in with a face, fingerprint or screen lock instead of the password and code. A passkey only answers Barakah's own address, so a copied site cannot use it. The server keeps no secret that could sign in, and what it keeps is sealed.
- **Sessions:** `HttpOnly`, `Secure`, `SameSite` cookies; changes are refused from other sites.
- **Each household only sees itself:** every query is limited to one household, and Postgres row rules enforce it again on the tables that hold household records.
- **The assistant:** emails, phone numbers and amounts ("₹500", "45 dirhams", "पचास हज़ार", "do lakh", "45 on lunch") are hidden before a typed question goes to Grok or Claude. What is in a person's Daily is not sent. Nothing changes without your confirmation.
- **The App console:** has its own password, its own authenticator and recovery codes, and 15-minute sign-ins. On the iPhone it also signs out when you leave the app.

What is not:

- **One server key opens every household.** Whoever controls the server and its secrets could read the data. The console's limits are rules in the app, not a lock against that person.
- **Not sealed:** household names, roles, dates, settings and the addresses alerts are sent to.
- **Row rules are a second check, not a wall:** the server connects as the database's owner and steps down to a limited role for each query. A few tables, such as the list of members, have no row rule.
- **Choices left to people:** the authenticator is optional for Editors and Viewers. A recovery key exists only once a household's owner makes one; without it, a lost server key means lost data.
- **A passkey is as safe as where it is kept.** Whoever can unlock that phone, computer or password manager can sign in with it. Remove it in Barakah if you lose the device.
- **A few amounts can still be sent.** The assistant's model sees a small number that looks like a day or a count ("in March 20 for tea", "45 days"), a number word with no money word or "hundred" or "thousand" beside it ("पचास दिए"), a misspelled number word, and number words in languages the app does not speak.
- **Speaking aloud** sends the recording to xAI.

## Repository

```text
barakah-family-ledger/
├── apps/barakah-web/    The website and its API (this is what is published)
│   ├── api/             HTTP handlers: sign-in, ledger, Daily, assistant, App console
│   ├── lib/             Server code: encryption, database, assistant, email
│   ├── src/             The web app
│   ├── migrations/      Database changes, applied on start
│   ├── tests/  e2e/     Unit tests (Vitest) and browser tests (Playwright)
│   └── docs/            Which test covers which address
├── apps/barakah-ios/    The iPhone and iPad app (SwiftUI), installed from a Mac
├── docs/                Architecture, checks, emails
└── .github/workflows/   Lint, tests, build, security scans, publishing
```

## Run it on your Mac

Needs Node.js 22 or later.

```bash
git clone https://github.com/mosufyan/barakah-family-ledger.git
cd barakah-family-ledger/apps/barakah-web
npm install
cp .env.example .env.dev
npm run dev:local
```

`.env.dev` holds only made-up local values and Cloudflare's test keys; the database stays in memory. [`.env.example`](./apps/barakah-web/.env.example) explains every setting: what it is, where it is used and where the real value comes from. Real keys never go in a file in this repository.

| Command | What it does |
|---|---|
| `npm run dev:local` | The site with local test settings |
| `npm test` · `npm run lint` | Unit tests · lint |
| `npm run test:e2e` | Browser tests on phone, tablet and desktop sizes (Chromium) |
| `npm run build` | Production build |

To install the iPhone app, see [`apps/barakah-ios/README.md`](./apps/barakah-ios/README.md).

## Hosting

The site runs on **Google Cloud Run** at [barakah.mohammedsufyan.com](https://barakah.mohammedsufyan.com), with a **Neon** Postgres database and secrets in Google Secret Manager. See [`HOSTING.md`](./apps/barakah-web/HOSTING.md).

## Docs

| Doc | About |
|---|---|
| [Architecture](./docs/ARCHITECTURE.md) | How the pieces fit together |
| [Hosting](./apps/barakah-web/HOSTING.md) | Secrets, publishing, the security baseline |
| [Emails](./docs/EMAILS.md) | Every email Barakah sends |
| [Checks](./docs/CI.md) | What runs on every change |
| [Assessment](./docs/ASSESSMENT.md) | Scores for security, monitoring, features and design, and what holds each one down |
| [Settings](./apps/barakah-web/.env.example) | Every server setting, explained |
| [iPhone app](./apps/barakah-ios/README.md) | Installing from a Mac with Xcode |

## Privacy

Barakah is a private service for the families invited to it. This repository holds its code only: no family's data, passwords or keys. Everything in the tests, guides and pictures is made up.

Found a security problem? Please use **Security → Report a vulnerability** on GitHub, not a public issue.

No licence is given, so all rights are reserved.
