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
    Console["🏛️ Admin console<br/>website and iPhone"]:::amber
  end
  subgraph Edge["Cloud Run: server.js and api/"]
    Auth["🔑 Sign-in<br/>password · code · passkeys · invites"]:::blue
    Ledger["📒 Money<br/>Family · Daily · zakat · exports"]:::blue
    Ask["🧠 /api/assistant/*<br/>answers only, for now"]:::blue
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
| How to use Barakah | In both apps, one list: `src/guides.js`. On the website each guide shows a clip of the website itself, light or dark as the page is, led by its steps; it is asked for only when the guide is opened, and a guide that cannot be filmed keeps its picture. `scripts/web-films.mjs` records them, with the times of the steps in `src/guide/web-clips.json` |
| Daily | Each person's own transactions: add now or schedule, transfers between currencies at today’s rate or one’s own (the rate is never stored: it is what arrived against what was sent, `transferRate.js` and `TransferRate.swift`), repeats (also made from Family's old fixed costs, which stay saved but are no longer shown), receipts, import and export, sharing with chosen people, everyone or the Barakah admin, to view or to edit. Its totals go into Family by themselves (`lib/dailySync.js`) |
| Wallets · Budget | Spending, cash, savings, investments, retirement, children and debt wallets per country; monthly budgets |
| Family | The yearly ledger for up to 12 countries: income, expenses and investments from Daily, year over year. One line under the totals says how the year's exchange rates stand and opens them |
| Zakat | A place of its own beside Family in both apps, with its own page colours. Assets, metals, nisab (Hanafi or rounded), Islamic date, due, given and left; giving goal. Freeze a year; copy last year's rows; investments by what was invested or today's worth |
| Frozen Zakat | A year's `zakatFrozen` is a complete copy (rows, rates, rules, earlier years, due, given, in every currency offered). `resolveZakatSheet` in `src/zakat.js` answers from it, so the page, iPhone core and assistant all do. `keepZakat` in `src/zakatYear.js` runs inside `writeLedger`, the one place Family is saved: a frozen year keeps its Zakat whoever saves, a save without the key keeps the copy, and `null` unfreezes. Only the household owner freezes and unfreezes; the server makes the copy again itself and writes the name and time, and skips it when the figures are not the ones the owner saw. Years that were not taken are in the answer as `zakatKept` |
| Earlier years in Zakat | Nothing chosen: all of them up to 2026; from 2027 all but the year just before. Not used in a year from 2027 on in which someone counts their own money (see [Zakat from 2027](#zakat-from-2027)) |
| Admin console (website and iPhone) | Barakah admin: households, start links, requests, features and limits, the assistant's AI settings, health, log. No money, except Family, Zakat or one person's Daily while the household has opened it |
| Currencies and rates | Each year's exchange rates, one row for each currency: today's rates, and freeze or unfreeze for the whole year, by the household's owner only. In Settings on the website, and after Years and countries on the iPhone. Both read `ratesPage` in `src/figures.js`. A household with only US dollars does not see it. At the end of Daily's overview, Budget, Family and Zakat, one line says the rate of the chosen year, and only that one (`ratesWords` in `src/daily/views.js`, `rateWords` in `src/figures.js`) |
| Categories | In one place: Daily tools. Zakat's own are made in Zakat. Categories Family once had of its own stay saved there, so old lines keep their names, and each person who may change Family can bring them into their Daily with one tap (`src/daily/oldCategories.js`, `OldCategories.swift`). Nothing is added by itself, and a second tap adds nothing twice |
| Settings | Profile, sign-in and security, devices, notifications, currencies and rates, reports and backup, ways back in |
| Manage household | People and invites, assistant access within the Barakah admin's limits, shared files, chats, alerts and sign-in activity, help from the Barakah admin |
| Assistant | Type, Talk or a live call; answers only (cards to confirm are built, and off in `src/assistant/changes.js`); Ask the household owner (everyone else) |
| Export | PDF, Excel, CSV, share card, with the Dashboard's own cards: rates, giving, each country and years. Daily's report uses the same rules (`src/daily/overview.js`), and the person chooses what goes in: parts, kinds of transaction and wallets. Wallets and net worth are off until turned on |
| Page colours | Overview, Budget, Wallets, Family and Zakat each have a colour for the top and one for the rest, kept in the person's own Daily settings (`src/pageColors.js` has the maths: every shade keeps its words at 4.5:1). A save from an app that does not know them keeps what was stored, and people a Daily is shared with never get the Family and Zakat ones |
| Daily files | One fixed set of columns that both apps write and read back whole (`src/daily/table.js`, `DailyImport.swift`). The made-up files in `apps/barakah-web/tests/fixtures` hold both to the same letters; PDF and pictures are for reading only |

## Assistant stack

| Layer | Path | Role |
|-------|------|------|
| Widget UI | `src/assistant/` | Panel, voice stage, captions, Confirm cards, Mermaid mount |
| Reply formatter | `src/assistant/formatReply.js` | Escaped rich text, literal contacts, fenced Mermaid |
| Client | `src/cloud.js` (+ helpers) | Cookie session calls to `/api/assistant/*` |
| Ask / voice | `lib/assistant/ask.js`, `voiceTurn.js`, realtime helpers | Grounded answers, STT→answer→TTS, S2S tools |
| Privacy | `lib/assistant/llmPrivacy.js` | Redact personal details and cloak amounts before Grok or Claude |
| Policy | `lib/assistant/policy.js` | What each role may do, limits, `siteLockdownBanner` |
| Daily | `lib/assistant/daily.js` | Answers about a person's own Daily on the server; typed, its contents go to no AI service. Asked aloud, the short spoken answer goes to the voice service (see Spoken answers) |
| Live agent | `lib/assistant/liveSessions.js` | Escalate (everyone but the owner), owner reply |
| Wording | `lib/assistant/plainQuestion.js`, `sameQuestion.js` | One question can be put in many ways; these read greetings, typing slips, months and everyday wording the same everywhere |
| Planning | `lib/assistant/planAhead.js`, `goals.js`, `insights.js` | Forecasts, budgets, saving goals, emergency money, debts, investing and where to cut, worked out on the server from the last whole months, with one-time purchases left out |
| Hearing | `lib/assistant/heard.js` | Cuts a very long message or a long run of spaces or dots before anything reads it |
| Other wordings | `lib/assistant/reword.js`, `askForm.js`, `formCheck.js`, `formAnswer.js` | With the household's "Smart answers" and the person's own yes, both off by default, most questions go to Grok or Claude, everything outside a short list of plain wordings. Only the person's own words go, with amounts and members' names hidden, plus today's date and fixed instructions. The service fills in a small form about what is asked. The form is checked here and the answer is worked out here; nothing the service writes is shown. A change Barakah recognises is not sent; one it does not recognise may be, and a form never makes a change. Suggestion buttons (`ownWords.js`) and short follow-ups are never sent. With the setting off, a reader on the server (`plainForm.js`, `formHere.js`) fills in the same form and nothing is sent |
| A person's own yes | `lib/smartAnswers.js`, `/api/smart-answers` | Holds the notice, its version, and each person's yes to it (`member.smartAnswers`). Only that person can change it. A changed notice or a new service asks again |
| More about Daily | `lib/assistant/dailyMore.js` | Top categories, what repeats, what grew, one thing against another, and what a price rise does to a usual month |
| Right kind of answer | `lib/assistant/unplaced.js` | Says so when a word was not understood, instead of giving a total for everything, and stops a total being given to "how do I" or "add this" |
| Spoken answers | `lib/assistant/aloud.js`, `wordsForVoice` in `llmPrivacy.js` | Makes the short answer that Grok's voice says, with its amounts and dates, for push to talk and live calls. Members' names, emails, phone and account numbers are taken out. The full answer, its rows and its charts are not sent |
| Voice privacy | `lib/assistant/voicePrivate.js` | For an app that does not ask for spoken amounts: keeps an answer with an amount, a date or a member's name away from the voice service. Also takes out names in letters other than Latin for the others |
| Staying on topic | `lib/assistant/offTopic.js` | Turns away what is not about Barakah, and other households, before any AI service could see it |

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
  Facts -.->|"most wordings, if this<br/>person said yes: words only,<br/>amounts and members' names hidden"| Plain["🔁 Grok or Claude<br/>puts it another way"]:::coral
  Plain -.->|"a question, never an answer"| Facts
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

- **Spoken audio** may flatten markdown for TTS; **captions and transcript** keep full rich text + diagrams.
- **Talk to owner** defaults off for owners (`escalate: false`); on for everyone else.
- **Pause** (incident or maintenance) is set by the Barakah admin on the console's Assistant page. It shows a banner to everyone and stops the assistant.

### Writes

**Cards are switched off in this release.** In a separate check 9 of 77 were wrong in a way that matters. `src/assistant/changes.js` turns them on or off for the server, the website, the Guide and the iPhone together; while off, no route makes or saves one. What follows is how they work when on.

Each card has a colour by how much is at stake (`RISK_BY_ACTION` in `src/assistant/confirmCard.js`): 🟢 low, such as adding an expense; 🟠 medium, such as changing one; 🔴 high, such as deleting one, removing a person or restoring a backup.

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

### The Barakah admin and a household's money

```mermaid
sequenceDiagram
  autonumber
  actor O as Household's owner
  actor P as Anyone in the household
  participant B as Barakah
  actor A as Barakah admin
  A->>B: Signs in to the console (15 minutes)
  B-->>A: Households, people, health. Money is locked
  A->>B: May ask for access. Asking opens nothing
  O->>B: Opens Family and Zakat, to view or to edit
  P->>B: Opens their own Daily, to view or to edit
  B-->>P: A banner with Stop shows until it ends
  A->>B: Opens what was allowed
  B->>B: Logs looks, once an hour for each page, and every change
  P->>B: Stops it, or the time runs out
  B-->>A: Locked again
```

| | View | View and edit |
|---|---|---|
| Ends by itself after | 24 hours, or 1 hour, 7 days or 30 days | 1 hour, or 24 hours or 7 days |
| Without an end | "Until I turn it off": asks for a passkey or authenticator, with a reminder by email each month | Never |
| Never allowed | Inviting, roles, exchange rates, deleting a year, export and backup | The same |

`lib/grants.js` decides what is open and until when, `lib/adminAccess.js` what is shown and changed. A private wallet and everything in it is left out before anything is sent. In Family and Zakat each line gets a code that works only for that grant, because a line's own number can say whose Daily it came from. Handing the household to someone else ends the access its owner gave, for good.

- **Every look and every change** checks the grant again. A change checks it a second time right before it is saved, so one that is under way when access ends is not saved.
- **A change** is one line in Family or Zakat, or one income or expense in a Daily, saved under the name "Barakah admin". Lines that come from someone's Daily cannot be changed in Family, and transfers between wallets cannot be changed at all.
- **Asking** (`api/console/access.js`) opens nothing. An ask nobody answers ends after 7 days, and after "Not now" the admin waits a day.
- **What people are told:** everyone in the household sees the banner for Family. In Activity, looks at one person's Daily and changes in it are shown only to that person and the owner. These lines are kept 14 days; the console's own log cannot be edited or cleared by the app. Changes to Family and Zakat are also in Family's own list of changes, the newest 200.

### Roles and sharing

```mermaid
flowchart LR
  R["🛂 Request"]:::teal --> M{"Whose money<br/>is it?"}:::amber
  M -->|"Family, Zakat"| W{"Role"}:::blue
  W -->|"Owner, Editor"| Y["✅ See and change"]:::green
  W -->|"Contributor, Viewer"| L["👀 See only"]:::purple
  M -->|"Own Daily"| Y
  M -->|"Someone else's Daily"| S{"Shared<br/>with me?"}:::blue
  S -->|"to edit"| Y
  S -->|"to view, or I am a Viewer"| L
  S -->|"No"| N["🔒 Refused"]:::coral
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

- **Roles** are in `src/roles.js`, used by the website, the server and, through the shared calculations, the iPhone app. The server checks them on every request, whatever the screen shows.
- **A Contributor's Daily** goes into Family on the server (`lib/dailySync.js`), so they never write to the family's ledger themselves. A Viewer's Daily stays out of Family, and the app says so.
- **Changing a role** (`lib/memberRole.js`) signs the person out and brings Family in line: a Daily that starts to count goes in, and one that stops counting is taken out. Their own Daily is not touched.
- **Limits** are in `src/limits.js`: people, countries, transactions, wallets, categories, repeats, receipts, and the size of a save. The server refuses what is over them with a sentence that says which one. `src/roleView.js` shows the main ones, with the roles and rules, when someone asks for access, accepts an invite or starts a household, and beside the list of people. The invite email and the iPhone app (`RoleViews.swift`) say them from the same lists.
- `tests/roleShareMatrix.test.js` walks 110 made-up households and `tests/grantMatrix.test.js` 100, with every role, sharing choice and length of access.

### Sharing one's own Daily

```mermaid
flowchart LR
  P["🧾 Your Daily"]:::teal --> C{"Who?"}:::amber
  C -->|"chosen people"| R{"View, or<br/>view and edit"}:::blue
  C -->|"everyone, people who<br/>join later too"| R
  C -->|"nobody"| N["🔒 Only yours"]:::coral
  P --> H["🙈 Private wallets<br/>left out on the server"]:::purple
  H --> R
  R --> V["👀 They see it<br/>without those"]:::green
  R -->|"edit, and not a Viewer"| M["✍️ Their change is merged<br/>into the whole book"]:::green
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

- **Only the person themselves** can share it, stop it, or choose which wallets are private (`POST /api/daily`). A Viewer can share theirs too.
- **What is shared** is kept sealed in the same row as the Daily (`lib/dailyShare.js`). Anything unclear in it is read as less, never more.
- **A private wallet** takes with it everything that would give it away: its transactions, and any country, category, group or budget limit that only it uses. Money moved between it and a shared wallet is counted in what the shared wallet began with, so balances are still right.
- **An edit by someone else** is compared with what they were shown, then merged into the whole book. They can change transactions and repeats, not wallets, categories, the budget or settings. The server writes who made it, whatever the device says.
- **Someone it is not shared with** gets the same answer as for a person who does not exist. Someone who becomes a Viewer can only look from then on.

### In detail

- **Household sign-in:** email and password, session cookie `fl_session` for 7 days. An authenticator is required for the owner on the live site and optional for the other roles.
- **Passkeys** (`lib/passkeys.js`, `api/auth/passkeys/`): the server asks a random question that lasts 5 minutes and works once, kept only as a hash. A device answers it after checking the person's face, fingerprint or screen lock, so a passkey counts as both steps and no code is asked for. The address it must answer for comes from `APP_ORIGIN`, never from the request. Adding or removing one asks for the password, and a code where there is one, and the member is told by email and in Activity. Signing out everywhere and changing the password leave passkeys in place, and the person is told how many they still have. Setting a new password from a "Forgot password" link, or resetting someone's authenticator, removes theirs, together with any being added at that moment. The Admin console does not take them. The iPhone app asks through `/passkey-app.html`, a page of the site that signs only its own version of the question (`src/passkeys/appRequest.js`). The server makes a question that fits it only for a known device (`lib/knownDevice.js`), and only for the member who signed in there. So another app that opens the page gets an answer that signs it in nowhere, and the server's one-time token never leaves the app. The page adds a passkey only for a request that carries the server's own mark, checked at `/api/auth/passkeys/app-page`.
- **Known devices** (`lib/knownDevice.js`): a device that has signed in before is not held back by the limit on one account's tries, so nobody can lock a person out by guessing. It keeps a small limit of its own, and the limit for each visitor still applies. A new password or signing out everywhere forgets it.
- **Admin console:** separate cookie `fl_app`, own password, own authenticator with recovery codes, 15-minute sign-ins. Until its own authenticator is set up it takes the founding owner's household codes. A device that has signed in to the console before (cookie `fl_app_device`, `lib/consoleDevice.js`) is not held back by the sign-in limit all callers share, so a stranger cannot use that limit up to keep the Barakah admin out; every other limit still applies. A new console authenticator forgets all such devices. The iPhone keeps `fl_app` in memory only and signs out when the app is left, except on the page that sets up the authenticator: 3 minutes away are allowed there, and coming back asks for the phone's owner. The authenticator's key, recovery codes and start links are never stored on the phone, and its Copy buttons stay on that phone and clear after 10 minutes.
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
  S -->|"Viewer: no"| O["👀 Only theirs"]:::amber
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

### How each person's investments count

```mermaid
flowchart LR
  W["📈 My investments<br/>in Daily, by kind"]:::teal --> C{"How do they<br/>count?"}:::amber
  C -->|"Everything I moved in"| L["👨‍👩‍👧 Family's yearly totals<br/>always what was invested"]:::blue
  C -->|"Only what's invested"| M["➖ Less cash<br/>still waiting"]:::blue --> L
  C -->|"Pick myself"| H["✍️ Ticked or typed"]:::blue --> L
  C -->|"Don't count"| N["🔒 Stays in Daily"]:::coral
  W -->|"only if I choose<br/>Today's worth"| K["👁️ The kind's sum today<br/>never a wallet or a name"]:::purple
  K --> B["Shown beside the total,<br/>never added to it"]:::green
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

The choices are kept in the person's own Daily (`settings.invest`) and nobody they share it with receives them. `src/daily/familyInvest.js` does the sums for the server, the before and after, and both apps. Family holds only `investWorth` and `investKinds`, which the server writes and a device cannot. Private wallets are never in a worth. It goes when its person takes it back, leaves, or becomes a Viewer, and when the country is turned off.

### Zakat from 2027

Years up to 2026 are worked out as they always were, and a frozen year never moves. From 2027, once someone says yes, a year counts what people have:

```mermaid
flowchart LR
  C["🏦 Banks and cash<br/>every country"]:::teal --> H(("➕ What you<br/>have")):::blue
  I["📈 Investments<br/>what you put in,<br/>or worth now"]:::purple --> H
  G["🥇 Gold and silver<br/>carried over from<br/>last year"]:::amber --> H
  M["✅ Accounts you include<br/>and things you add"]:::green --> H
  H --> N{"This year's<br/>new money?"}:::amber
  N -->|"leave it out<br/>(usual)"| L["➖ Came in, less spent,<br/>less what went to accounts<br/>that are not counted"]:::coral
  N -->|"count it"| D
  L --> D["➖ Debts<br/>cards in full, loans for<br/>the next 12 months"]:::coral
  D --> T["⚖️ What counts<br/>at or above nisab"]:::blue --> Z["🌙 2.5%"]:::purple
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

- **The Zakat year** runs up to the day before the Zakat date. With 1 Ramadan, 2027 counts 18 February 2026 to 7 February 2027.
- **New money** is the household's choice (`zakatRules.newMoney`: `out`, also when it is missing, or `count`). Some scholars leave it out until it has been yours for a year; many count all you have on the Zakat day. The page shows what Zakat would be either way. Gold bought since the last Zakat day (`newGrams`) follows the same choice. Only the household's owner and Editors can change it, and a save from an app that does not know the choice keeps it.
- **Each person's countries are added up first**, so money sent from one to another is never new, and one person's new money never comes off what another has.
- **Left out unless their person includes them:** retirement, children's accounts, insurance, gift cards and other accounts left out of net worth.

```mermaid
flowchart LR
  B["📔 My Daily<br/>accounts, names,<br/>transactions"]:::teal --> Y{"Did I<br/>say yes?"}:::amber
  Y -->|"no"| X["🔒 Nothing leaves"]:::coral
  Y -->|"yes"| S["🧮 The server adds up<br/>my totals for each country"]:::blue
  P["🙈 Private wallets"]:::coral -->|"never in the totals"| S
  S --> F["👨‍👩‍👧 Household<br/>cash, kinds of investment,<br/>debts, new money"]:::green
  S --> O["👤 Me alone<br/>the accounts behind it"]:::purple
  F -.->|"not shown"| A["🛠️ Barakah admin"]:::coral
  F -->|"owner freezes"| Z["❄️ A copy without<br/>people's names or ids"]:::blue
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

- **Choices** are in the person's own Daily (`settings.zakat`). People a Daily is shared with never get them and cannot change them. `POST /api/daily` with `zakat` reads and changes only the signed-in person's own; a Viewer is refused, and so is a change for a frozen year.
- **Family** holds only `zakatMoney`: totals for each year, person and country. Everyone in the household gets them, so a total can be told apart by person, but never an account, a name or a transaction. The server alone writes them, and puts its own back whatever a device sends.
- **They go** when their person says no, leaves or becomes a Viewer. A wallet made private leaves them at once, in earlier years too. A country or year removed from Family takes its totals with it.
- **Freezing:** the server works the year out again and refuses figures that differ from those the owner saw. The copy keeps the totals, under `p1`, `p2` and so on, also after someone leaves.
- **Code:** `src/daily/zakatMoney.js` (one person's totals), `src/zakat.js` (the sheet), `src/zakatYear.js` (years, gold, freezing), `src/zakatNotes.js` (the notes and diagrams both apps show), `lib/dailySync.js` (writing them to Family).

### A year's exchange rates

```mermaid
flowchart LR
  Y{"Which year?"}:::amber -->|"this year or later"| T["📈 Follows today's rate"]:::blue
  Y -->|"finished"| K["📌 Keeps the rate it has<br/>a new one starts with<br/>15 November's"]:::purple
  T -->|"owner freezes it"| Z["🧊 Stays as it is"]:::teal
  Z -->|"owner frees it"| T
  O["👑 Household owner"]:::amber -->|"sets, freezes, frees"| Y
  X["✏️ Anyone else's save"]:::coral -->|"rates put back<br/>as they were"| Y
  Z --> F["👨‍👩‍👧 Family · Daily · Zakat<br/>use the same rate"]:::green
  K --> F
  T --> F
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

- They are set on their own page, Currencies and rates. Family only says how they stand.
- `keepRates` in `lib/yearRates.js` puts back every rate in a save that is not the owner's. An Editor may add a year or a country; it starts with the usual rates, not with ones they typed.
- A finished year that has no rate for one of its currencies gets its first one from the European Central Bank's rates of 15 November, through Frankfurter. When the bank has none for that currency, today's is used and shown as close, not settled, until the owner types another (`rateGuess`).
- The Barakah admin's access and the assistant for anyone but the owner cannot change a rate.

### Bringing in a file

```mermaid
flowchart LR
  A["📗 Barakah's own<br/>CSV or Excel"]:::teal --> R["🔎 Read in the app<br/>nothing saved yet"]:::blue
  B["🏦 A bank, another app<br/>or a spreadsheet"]:::teal --> R
  R --> S["👀 What will be added,<br/>what is left out and why"]:::amber
  S -->|"Import"| D["🧾 Your Daily<br/>ones already there<br/>are skipped"]:::green
  S -->|"Cancel"| N["Nothing<br/>changes"]:::coral
  D --> T["↩️ One import can be<br/>taken out again"]:::purple
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

- **Barakah's own export** comes back with its transactions, wallets, groups, categories and colours. Importing it twice adds nothing twice.
- **Another file** needs only a date and an amount. CSV, TSV, text and `.xlsx` are read. Column names are guessed and can be chosen by hand. A bank's two columns for money out and money in become one amount. Dates that could be read either way are asked about. A row that cannot be read is left out and shown with the reason, never guessed.
- **Not in a Daily CSV or Excel file:** repeating transactions, the budget, settings and receipt photos. The file of everything, from Reports and backup, holds the first three.
- **The file of everything** is an Excel file, locked with a password unless the person chooses otherwise. On the website, Owners and Editors bring it back from Settings, and tick which years to take and what to do with their Daily.
- **Taking out or replacing** an earlier import asks for the password, and a code where there is one.

### Tables

| Store | Purpose |
|-------|---------|
| `household_ledger` | Family: years, transactions, rates, zakat. Sealed |
| `daily_books`, `daily_receipts` | Each person's Daily, who it is shared with, its list of changes, and its receipts. Sealed |
| `households`, `household_members`, `household_invites`, `access_requests` | Households and people. Names of people, emails and join reasons are sealed; an email is found by a keyed fingerprint. Household names are sealed once `personal.mjs seal-rest` has been run; roles and dates are not |
| `passkeys`, `passkey_challenges` | Each member's passkeys: public key, name and device kind are sealed; a hash finds one, and its counter and dates are not sealed. Questions waiting for an answer |
| `household_grants`, `grant_requests` | What the Barakah admin was let into, by whom and until when, and what they asked for. Ids, kinds and times only: no names, no amounts |
| `secure_shares`, `secure_share_people` | Shared files, locked in the browser before upload; title and emails sealed |
| `household_settings` | Assistant settings and the Barakah admin's limits. Not sealed |
| Assistant tables | Waiting cards, chats and the audit words are sealed; counts are not |
| `app_owners`, `console_devices`, `app_starts`, the console's log | The Barakah admin's sign-in and remembered devices, start links and what was done |

### Latest database changes

| File | Adds |
|---|---|
| `044_contributor_role.sql` | The Contributor role, for members and invites. No row changes |
| `046_admin_access.sql` | On `household_grants`: what is open, whether to view or edit, whose Daily, its end and the last reminder. The new table `grant_requests`, with its row rule. Earlier grants still open the yearly totals only |

There is no file 045. Neither changes a row that is there, and both are safe to run twice. A server from before 046 sees every grant to view or edit as already over, so it opens nothing it should not.

### Keys

It is not end-to-end encrypted: the server holds the key and opens records to work with them. End-to-end encryption is planned, not built. Sealing is `lib/dataCrypto.js` and the list of sealed columns is `lib/vault.js`. One server key opens every household; an owner's recovery key is a second way in for their own.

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
