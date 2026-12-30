# Barakah Family Ledger CI

What GitHub Actions runs for **barakah-web**, why it matters, and how to run the same checks locally.

Related: [ARCHITECTURE.md](./ARCHITECTURE.md) · [README](../README.md) · workflow [`.github/workflows/barakah-web-ci.yml`](../.github/workflows/barakah-web-ci.yml)

---

## At a glance

```mermaid
flowchart LR
  P["📥 Pull request<br/>or main"]:::teal --> T["🧪 Lint, tests,<br/>build"]:::blue
  P --> S["🛡️ Security<br/>scans"]:::purple
  T --> E["🖥️ Browser tests in Chromium<br/>desktop · phone · tablet"]:::blue
  T --> W["🧭 Safari and Firefox<br/>desktop · phone"]:::teal
  T --> G{"main, all passed,<br/>publishing on?"}:::amber
  E --> G
  W --> G
  S --> G
  G -->|Yes| D["🚀 Publish to<br/>Cloud Run"]:::green
  D --> H{"Live site<br/>healthy?"}:::amber
  H -->|Yes| L["✅ Live"]:::green
  H -->|No| R["↩️ Back to the<br/>last version"]:::coral
  G -->|No| N["Nothing is<br/>published"]:::coral
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

## Trigger

| Event | Paths |
|-------|--------|
| `pull_request` | Every one, because `main` only takes a change whose checks passed |
| `push` to `main` | `apps/barakah-web/**`, this workflow file, `.gitleaks.toml` |

Concurrency cancels in-progress runs for the same ref.

## Who can change `main`

Meant for the public repository, and set in GitHub under **Settings → Rules**:

- Changes come only through a pull request, with every check passed and every comment settled. Nobody can skip this, the owner included.
- The owner (`.github/CODEOWNERS`) must approve. GitHub does not let anyone approve their own pull request, so the owner merges their own by ticking the option to pass that one rule.
- `main` cannot be deleted, and its history cannot be rewritten.
- Checks on a pull request from outside start only when the owner allows them, and never see a secret.

## Jobs

Working directory: `apps/barakah-web`.

### Lint, test, build

| Step | What | Local |
|------|------|--------|
| `npm ci` | Locked install (Node 22) | `npm ci` |
| `npm run lint` | ESLint | `npm run lint` |
| `npm test` | Vitest unit suite | `npm test` |
| `npm run build` | Vite production build; migrations no-op without `DATABASE_URL` | `npm run build` |

### Browser tests

`npm run test:e2e` (`scripts/e2e-all.sh`) runs Playwright on the production build in Chromium, at desktop, phone and tablet sizes. Each size runs in two parts, the assistant's tests and the rest, each on its own server. The server uses an in-memory database with a made-up household (`e2e/household.js`) and no secrets, and the browser blocks every other host, so it never touches the live household.

| Spec in `e2e/` | Checks |
|------|--------|
| `layout`, `targets`, `fill`, `focus` | Every page fits (also at 320 px), touch targets are large enough, keyboard focus |
| `a11y` | axe WCAG 2.1 A/AA on every tab, the assistant and sign-in, in light and dark |
| `auth`, `account-security`, `recovery`, `security` | Sign-in, authenticator, backup codes, recovery key; other websites refused, security headers, no private files or keys served, typed text never runs as code |
| `passkey-app` | The page the iPhone app opens for a passkey: adding, signing in, a hostile app that opens it, closing the window, opened without the app, six screen sizes in light and dark |
| `passkeys` | Adding, using, renaming and removing a passkey with a pretend device, cancelling, the suggestion in the email box, a browser without passkeys; the whole process on 11 screens from 320 px to a 4K television |
| `daily`, `daily-forms`, `daily-import`, `daily-share`, `sync` | Daily, its forms, import, sharing, and Family following it |
| `family-faults`, `invest`, `large-amounts`, `export-contents` | Family, investments, amounts, what an export holds |
| `settings`, `households`, `console`, `activity`, `inbox`, `push`, `share`, `secureShare` | Settings, separate households, the App console, Activity, chats with the owner, alerts, shared files |
| `guides`, `features` | How to use Barakah; the home page and How it works |
| `assistant-write`, `assistant-chart-pane` | Cards to confirm; charts |
| `assistant-gallery` | Pictures of the assistant, only with `GALLERY=1` |

First time only:

```bash
npx playwright install chromium
```

Build, then run:

```bash
npm run build
```

```bash
npm run test:e2e
```

### Safari and Firefox

The specs that matter most also run on Safari's engine (WebKit) and Firefox, at desktop and phone sizes, as four jobs side by side. `playwright.browsers.config.js` names them: every page's layout and accessibility, keyboard focus, sign-in and passkeys, Daily, Family, Settings, the App console and sharing. `passkey-app` runs on WebKit only, because the iPhone app opens that page in Safari's window. Reports made into a real PDF and alerts delivered to the background worker stay on Chromium, because Playwright can do neither elsewhere.

After `npm run build`:

```bash
npx playwright install webkit firefox
E2E_BROWSER=webkit npm run test:e2e:browsers -- --project=desktop
```

Use `E2E_BROWSER=firefox` for Firefox and `--project=phone` for the phone size. Run one size at a time: both would share one test owner.

If a CI run fails, download `playwright-report` (or `playwright-report-webkit-phone` and the like) from the run page for screenshots and traces.

### Security scans

| Scan | Finds |
|------|-------|
| `npm audit --audit-level=moderate` | Known vulnerabilities in dependencies |
| gitleaks (`.gitleaks.toml`) | Keys or passwords committed by mistake |
| semgrep | Unsafe code patterns |

Each action is fixed to one exact commit, semgrep to one version, and the gitleaks download is checked against its published checksum. Dependabot (`.github/dependabot.yml`) asks once a month to move the actions, the packages and the server image to newer versions.

## Notes

- **Deploy:** on `main`, after every check passes, the `deploy` job publishes to Cloud Run and checks the live site. The image carries its commit, so error reports from the browser and the server name the same version. It runs only while the repository variable `DEPLOY_ON_MERGE` is `true`. See [HOSTING.md](../apps/barakah-web/HOSTING.md#deploying).
- **Uptime:** UptimeRobot asks the live site for `/api/uptime` and `/api/health` every 5 minutes. It is not part of this repository.
- Docs-only changes under `docs/` or root `README.md` do **not** trigger this workflow unless `apps/barakah-web/**` also changes.
