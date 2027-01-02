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

Barakah is invite-only: there is no public sign-up. Other households cannot see a family's money. The Barakah admin's console shows none of it, except what someone in the household has opened to them for a while. See [Security](#security) for the limits of that.

## What it does

| | |
|---|---|
| **Daily** | Income, expenses and transfers as they happen, with today's rate or your own between currencies. Add now or schedule for later, repeat on any rhythm, attach receipts. Bring in Barakah's own CSV or Excel export, or a file from a bank, another app or a spreadsheet. |
| **Wallets** | Spending, cash, savings, investments, retirement, children and debt wallets per country, with net worth in one currency. Investment wallets show what you put in, what it is worth now, the cash and the gain or loss. |
| **Budget** | Monthly budgets by section, with what is left as the month goes. |
| **Family** | The family's yearly ledger for up to 12 countries: income, expenses, savings and investments, with exchange rates for each year that only the household's owner sets or freezes. Each kind of investment can count as what was put in or what it is worth today. |
| **Zakat** | What you own, the nisab (Hanafi or rounded weights), a lunar year or an Islamic date, what is due, what is given and what is left. A finished year can be frozen. |
| **Giving** | A monthly giving goal with progress. |
| **Assistant** | Ask in words or by voice about spending, saving, budgets, goals, forecasts, debts, investing and zakat, and get totals with charts. Adding and changing by asking is built but switched off until it reads people more reliably; use **+** in Daily. It answers about Barakah and nothing else. |
| **Households** | Owners invite family with one of [three roles](#who-can-do-what). The Barakah admin runs the service from the Admin console, on the website or the iPhone, and decides which features each household gets. |
| **iPhone app** | The same features in a native app, with widgets, Siri and Face ID. |

## Who can do what

```mermaid
flowchart TB
  O["👑 Household owner<br/>also people, rates,<br/>deleting years, recovery"]:::amber
  E["✏️ Editor<br/>also adds and changes<br/>Family and Zakat"]:::blue
  C["🤝 Contributor<br/>their Daily counts<br/>in Family"]:::purple
  V["👀 Viewer<br/>looks only"]:::teal
  F["👨‍👩‍👧 Family and Zakat"]:::green
  O ==>|"everything"| F
  E ==>|"see and change"| F
  C -->|"see; own totals go in"| F
  V -.->|"see"| F
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

| | 👑 Household owner | ✏️ Editor | 🤝 Contributor | 👀 Viewer |
|---|:---:|:---:|:---:|:---:|
| Keep their own Daily | ✅ | ✅ | ✅ | ✅ |
| Their Daily counts in Family | ✅ | ✅ | ✅ | ❌ |
| See Family and Zakat | ✅ | ✅ | ✅ | ✅ |
| Change Family and Zakat | ✅ | ✅ | ❌ | ❌ |
| Share their own Daily | ✅ | ✅ | ✅ | ✅ |
| Change a Daily shared with them, if its owner allows it | ✅ | ✅ | ✅ | ❌ |
| Invite people and change roles | ✅ | ❌ | ❌ | ❌ |
| Set or freeze a year's exchange rate, delete a year | ✅ | ❌ | ❌ | ❌ |

- **Sharing a Daily** is each person's own choice, whatever their role: with chosen people, with everyone, or with the Barakah admin. Each can view, or view and edit. Private wallets stay hidden from all of them, and changes carry the name of whoever made them. The totals of a private wallet still count in Family, by category, without the wallet's name.
- **Exchange rates:** this year follows today's rate until the household's owner freezes it. A finished year keeps the rate it has. Nobody else can set, freeze or free one, the Barakah admin included.
- **The Barakah admin** runs the service and sees no household's money until someone lets them in. Only the household's owner can open Family and Zakat; each person can open only their own Daily. Looking ends after 24 hours unless another time, or "Until I turn it off", is chosen. Editing ends after 1 hour, or 7 days at most. Activity says when the admin looked, at most once an hour for each page, and lists each change. What was done in one person's Daily is shown only to that person and the owner.

### Limits

| | Most |
|---|---|
| People in one household | 100 |
| Countries in one household | 12 |
| Transactions in each person's Daily | 20,000 |
| Wallets in each person's Daily | 200 |
| Receipts | 300 for each person, 3,000 for a household, 5 on one transaction |

People see these when they ask for access, start a household, get or accept an invite, and beside the list of people in the app. The limit of 3,000 receipts for a household is told only when it is reached. The server refuses what is over a limit and says which one. They are kept in one place, [`src/limits.js`](./apps/barakah-web/src/limits.js).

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
- **The assistant:** emails, phone numbers and amounts ("₹500", "45 dirhams", "पचास हज़ार", "do lakh", "45 on lunch") and the names of household members are hidden before a question goes to Grok or Claude. So are account numbers, and any other run of four or more digits that is not a year or a date. It cannot change anything for now.
- **Understand me better:** most of what you type or say to the assistant goes to Grok or Claude, with today's date. The service only says what is being asked, such as what, whose and when, in a short form that Barakah checks and then works out itself. That happens only when two people have said yes: the Barakah admin for the household, and you for yourself, in Settings (on the iPhone, behind your profile button at the top). It is off until then, and nobody can turn it on for you. A change Barakah recognises, such as "add 20 for lunch", is not sent; one it does not recognise may be. Barakah's own suggestion buttons and short follow-ups, such as "and last month?", are never sent. Shop names and other people's names go as you typed them. Transactions, balances, totals and answers are not sent: Barakah works those out itself. If the notice changes, or a new service is added, you are asked again. You can turn it off at any time. The sound of asking aloud and of live calls is separate: it goes to Grok's voice service whether this is on or off, and so does the short answer that is said, with its amounts.
- **Access for the Barakah admin** is given by the household, never taken. It ends by itself unless the person chose "Until I turn it off", which is for looking only and brings a reminder by email each month, where email is set up. It can be stopped at once, shows a banner while it is open and never allows inviting, changing roles or exchange rates, deleting a year or exporting.
- **The Admin console:** has its own password, its own authenticator and recovery codes, and 15-minute sign-ins. On the iPhone it also signs out when you leave the app.

What is not:

- **It is not end-to-end encrypted.** The server holds the key and opens the records to work with them. End-to-end encryption is planned, not built.
- **One server key opens every household.** Whoever controls the server and its secrets could read the data. The console's limits are rules in the app, not a lock against that person.
- **Not sealed:** roles, dates, settings, counts and the kinds of security events. Household names and the addresses alerts are sent to are sealed only once `personal.mjs seal-rest` has been run on the server ([hosting guide](apps/barakah-web/HOSTING.md)); until then they are readable in the database.
- **Authenticator secrets** are encrypted with AES-256-GCM under a key of their own. The post-quantum lock is added to them after that same step, at each person's next sign-in with a code.
- **Row rules are a second check, not a wall:** the server connects as the database's owner and steps down to a limited role for each query. A few tables, such as the list of members, have no row rule.
- **Choices left to people:** the authenticator is optional for everyone but the household's owner, and for one kind of access: letting the Barakah admin look "until I turn it off" needs an authenticator or a passkey. A recovery key exists only once a household's owner makes one; without it, a lost server key means lost data.
- **A passkey is as safe as where it is kept.** Whoever can unlock that phone, computer or password manager can sign in with it. Remove it in Barakah if you lose the device.
- **A few amounts can still be sent.** The assistant's model sees a small number that looks like a day or a count ("in March 20 for tea", "45 days"), a number word with no money word or "hundred" or "thousand" beside it ("पचास दिए"), a misspelled number word, and number words in languages the app does not speak. An amount from 2010 to 2035 with only a price beside it ("rent 2024") is read as a year and sent; "2024 a month" and "rent is 2024" are hidden.
- **A name is only known in the script it is saved in.** Accents, a missing accent, an added "s" and underscores make no difference, but a member saved as "Ayesha" is not recognised when someone writes "आयशा" or "عائشة", so that name is sent to the AI service, or to the voice service when it is in a spoken answer. A two-letter name such as "Om" is hidden only when it has its capital letter, and a one-letter name such as "王" is not hidden from the AI chat, only from the voice service.
- **Other words in a question are sent as they are.** With the AI chat on, a shop, a friend or a relative who is not in the household can be read by the AI service if you name them in a question.
- **Speaking aloud** sends the recording to xAI, with whatever was said in it. The short answer that Grok's voice says goes to xAI too, with its amounts, dates, categories and the names of wallets and shops, in push to talk and in a live call. This was the owner's choice, so that one voice says everything. Names of people in the household, email addresses, phone and account numbers are taken out first, and the full answer, with all its rows and charts, is not sent. A number of fewer than nine digits is not taken for a phone number. To keep amounts from xAI, type your question instead. An app that does not ask for spoken amounts hears only that the answer is on the screen.

## Repository

```text
barakah-family-ledger/
├── apps/barakah-web/    The website and its API (this is what is published)
│   ├── api/             HTTP handlers: sign-in, ledger, Daily, assistant, Admin console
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
