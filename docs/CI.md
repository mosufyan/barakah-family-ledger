# Barakah Family Ledger CI

What GitHub Actions runs for **barakah-web**, why it matters, and how to run the same checks locally.

Related: [ARCHITECTURE.md](./ARCHITECTURE.md) · [README](../README.md) · workflow [`.github/workflows/barakah-web-ci.yml`](../.github/workflows/barakah-web-ci.yml)

---

## At a glance

```mermaid
flowchart LR
  P["📥 Pull request<br/>or main"]:::teal --> T["🧪 Version · lint · unit tests<br/>coverage · build · page size"]:::blue
  P --> S["🛡️ npm audit · gitleaks<br/>Semgrep · Bandit · CodeQL"]:::purple
  P --> I["📦 Server image<br/>Trivy scan · headers"]:::purple
  T --> E["🖥️ Chromium<br/>desktop · phone · tablet"]:::blue
  T --> W["🧭 Safari and Firefox<br/>desktop · phone"]:::teal
  T --> G{"main, all passed,<br/>publishing on?"}:::amber
  E --> G
  W --> G
  S --> G
  I --> G
  G -->|Yes| D["🚀 Publish to<br/>Cloud Run"]:::green
  D --> H{"Live site<br/>healthy?"}:::amber
  H -->|Yes| L["🏷️ Tag and<br/>release page"]:::green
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

### Version, tests and build

Each is a check of its own on the pull request.

| Check | What | Local |
|------|------|--------|
| Version | The website and the iPhone app have the same number, and a changed app has one no release has yet | `node scripts/version.mjs` |
| Lint | ESLint | `npm run lint` |
| Unit tests | Vitest, speed limits included | `npm test` |
| Coverage | How much of the code the unit tests reach, no lower than the limits in `vitest.config.js` | `npm run test:coverage` |
| Production build and page size | Vite production build, and no page larger than its limit in `scripts/page-size.mjs` | `npm run build && npm run size` |

### Browser tests

`npm run test:e2e` (`scripts/e2e-all.sh`) runs Playwright on the production build in Chromium, at desktop, phone and tablet sizes. Each size runs in two parts, the assistant's tests and the rest, each on its own server. The server uses an in-memory database with a made-up household (`e2e/household.js`) and no secrets, and the browser blocks every other host, so it never touches the live household.

| Spec in `e2e/` | Checks |
|------|--------|
| `layout`, `targets`, `fill`, `focus` | Every page fits (also at 320 px), touch targets are large enough, keyboard focus |
| `a11y` | axe WCAG 2.1 A/AA on every tab, the assistant and sign-in, in light and dark |
| `auth`, `account-security`, `recovery`, `security` | Sign-in, authenticator, backup codes, recovery key; other websites refused, security headers, no private files or keys served, typed text never runs as code |
| `passkey-app` | The page the iPhone app opens for a passkey: adding, signing in, a hostile app that opens it, closing the window, opened without the app, six screen sizes in light and dark |
| `passkeys` | Adding, using, renaming and removing a passkey with a pretend device, cancelling, the suggestion in the email box, a browser without passkeys; the whole process on 11 screens from 320 px to a 4K television |
| `daily`, `daily-forms`, `daily-import`, `daily-share`, `sync` | Daily, its forms, import, sharing with one person and stopping, what a Viewer is told, and Family following it |
| `family-faults`, `fixed`, `invest`, `large-amounts`, `export-contents` | Family, its lists and the old fixed costs made repeating in Daily, investments, amounts, what an export holds |
| `settings`, `households`, `console`, `activity`, `inbox`, `push`, `share`, `secureShare`, `sharedFile` | Settings, separate households, the Admin console, Activity, chats with the owner, alerts, shared files: sending, showing and saving them |
| `guides`, `features` | How to use Barakah; the home page and How it works |
| `assistant-write`, `assistant-chart-pane`, `assistant-faces` | Cards to confirm; charts; who is speaking in the chat |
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

The specs that matter most also run on Safari's engine (WebKit) and Firefox, at desktop and phone sizes, as four jobs side by side. `playwright.browsers.config.js` names them: every page's layout and accessibility, keyboard focus, sign-in and passkeys, Daily, Family, Settings, the Admin console and sharing. `passkey-app` runs on WebKit only, because the iPhone app opens that page in Safari's window. Reports made into a real PDF and alerts delivered to the background worker stay on Chromium, because Playwright can do neither elsewhere.

After `npm run build`:

```bash
npx playwright install webkit firefox
E2E_BROWSER=webkit npm run test:e2e:browsers -- --project=desktop
```

Use `E2E_BROWSER=firefox` for Firefox and `--project=phone` for the phone size. Run one size at a time: both would share one test owner.

If a CI run fails, download `playwright-report` (or `playwright-report-webkit-phone` and the like) from the run page for screenshots and traces.

### Security scans

| Check | Finds |
|------|-------|
| Known vulnerabilities (npm audit) | Holes in the packages |
| Leaked secrets (gitleaks, `.gitleaks.toml`) | Keys or passwords committed by mistake, in every commit |
| Unsafe code (Semgrep) | Unsafe patterns in the website and the server |
| Unsafe Python (Bandit) | The same for the scripts in Python |
| Code Guard (CodeQL) | Unsafe paths that data can take through the code, such as typed text reaching a page unescaped; a pull request is checked in full, as `main` is |
| Server image (Docker build, Trivy, headers) | Holes in the image's system files. Then it starts the image and asks for the security headers, for private data (refused) and for hidden files (absent) with `scripts/smoke.mjs` |

Each action is fixed to one exact commit, each tool to one version, and downloads are checked against their published checksums. Dependabot (`.github/dependabot.yml`) asks once a month to move the actions and packages to newer versions, and once a week for the server image.

## Versions and releases

One number covers the website and the iPhone app. Set it in the pull request that changes either:

```bash
cd apps/barakah-web && node scripts/version.mjs 1.1.0
```

Raise the last part for a fix, the middle for something new, the first for a change that breaks how it worked before. After the merge, once the new version is live and healthy, the `release` job tags it (`v1.1.0`) and makes its release page, with every pull request since the last one. `/api/uptime` says which version is live. Dependabot's updates publish without a new release.

## Notes

- **Deploy:** on `main`, after every check passes, the `deploy` job publishes the image that was scanned to Cloud Run, then checks the live site: its version, database, security headers, and private data refused. If anything is wrong it goes back to the last version. The image carries its commit, so error reports from the browser and the server name the same version. It runs only while the repository variable `DEPLOY_ON_MERGE` is `true`. See [HOSTING.md](../apps/barakah-web/HOSTING.md#deploying).
- **Uptime:** UptimeRobot asks the live site for `/api/uptime` and `/api/health` every 5 minutes. It is not part of this repository.
- A pull request runs every check, also when only documents changed. After a merge, a change only under `docs/`, in the root `README.md` or in `apps/barakah-ios` does **not** run them on `main`, so nothing is published.
- **The assistant's questions:** `npm test` asks a fixed sample of the large set in `tests/assistantManyAsk.js`, because all of them take long. To ask them all, from `apps/barakah-web`: `MANY=all npx vitest run tests/assistantMany`. GitHub runs the sample only.
- **The iPhone app** is not built or tested on GitHub. Its checks run on a Mac by hand.
