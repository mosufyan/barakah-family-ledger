# Barakah for iPhone and iPad

A native iOS app for the household ledger at [https://barakah.mohammedsufyan.com](https://barakah.mohammedsufyan.com). It uses the same sign-in, the same shared book and the same calculations as the website, which stays in `apps/barakah-web`.

```mermaid
flowchart LR
  subgraph App["📱 On the iPhone"]
    S["SwiftUI pages"]:::teal
    J["Shared money rules<br/>ledger-core.js"]:::blue
    W["Widgets · Siri ·<br/>Dynamic Island"]:::amber
    L["🔒 Face ID lock<br/>and Keychain"]:::purple
  end
  Srv["🔐 Barakah's server"]:::green
  Web["🌐 Website's code"]:::teal
  L --> S
  S --> J
  S --> W
  S <-->|"same sign-in, same data"| Srv
  Web -->|"build-ios-core.mjs"| J
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
  style App fill:#14746F22,stroke:#14746F
```

## What it does

- **Five tabs**: Daily, Budget, Wallets, Family (Dashboard and Transactions) and Zakat. An **Ask Barakah** bar sits above them, with a microphone, and a **+** to add to Daily.
- **More** opens from your profile button, at the top right of each of them. It holds Daily tools, How to use Barakah, Activity, Years and countries, Reports and backup, People, and Sign-in and security. A household's owner also has Shared files, Chats with you, Barakah admin, Assistant access and Sign-in activity.
- **Daily**: each person's own everyday money, private until they share it with the household. Wallets, categories, budgets, repeating bills, receipts, a year view, import and designed exports.
- **Family** covers any of the countries the household has added. Its income and expenses come from Daily by themselves. Investments do too, unless you choose them yourself. Only chosen investments are added in Family.
- **Assistant** by typing, asking aloud or talking live. Grok's voice, made by xAI, says the short answer, so its amounts go there, without the names of people in the household. Its answers come with charts the app draws itself, and it answers questions only: cards that add or change something are built but switched off for now.
- **Sign-in** is a native form, so iOS offers to save the password, and to keep the authenticator's codes in Passwords. The app can also keep the email and password on this phone only and fill them in after Face ID; it never keeps codes, which have a Paste button. The website's bot check runs inside it. Invite, forgot-password and request-access forms are the website's own.
- **Passkeys**: sign in with Face ID instead of a password and code, and add, rename and remove yours under Sign-in and security. Sign in with your password once on each phone first. See [Passkeys in the app](#passkeys-in-the-app).
- **Understand me better**: behind your profile button, read the notice and turn it on for yourself. An AI service then reads most of what you ask, to understand it better. It is off until you turn it on, and hidden while your website has no such setting.
- **Admin console** for the Barakah admin, with everything the website's has: overview, health, start links, requests, the assistant's settings, questions, the log, and each household's features, limits, people and handover. It signs out after 15 minutes or as soon as you leave the app. The one exception is the page that sets up its own authenticator: you may be away for 3 minutes to fetch the code, and coming back needs Face ID or the passcode.
- **How to use Barakah**: a real clip or picture, steps and benefits for every feature, showing only what your role can do. The list is `src/guides.js` in the website, and its tests fail if a page has no guide.
- **In step with the website**: same account, same data. An open app looks for changes every 30 seconds.
- **Lock with Face ID**, with the phone's passcode as the fallback.
- **Reminders** you choose behind your profile button: daily, monthly, on your zakat date, and when someone else changes Family. They are made on the phone and never show amounts. iOS decides how often it lets the app check for changes, so that last one can be late.
- **Widgets**: Homes, Family this year, Daily, Wallets, Add to Daily, Zakat and Ask Barakah. On iOS 18 or later, Control Center buttons for Talk to Barakah and Add to Daily. Amounts stay out of widgets until you turn them on behind your profile button.
- **Siri and Shortcuts**: "What is left to spend in Barakah", "Add to Daily in Barakah", "Ask Barakah", "When is zakat in Barakah". Off for anything about money until you turn on **Use with Siri** behind your profile button, because Siri works without the app's own lock. Siri reads every entry back and saves only after a yes.
- **Hold the app's icon** to ask Barakah, open Zakat or add an expense in one of your countries.

Family used to keep a list of fixed costs, which was never in its totals. It is still saved, and shown nowhere. Someone who may change Family can make what they still pay repeating, under **Daily tools** and then **Repeating**.

## Install on your iPhone from a Mac

1. Install Xcode from the Mac App Store and open it once so it can finish setup.
2. Connect the iPhone with a cable, unlock it, and tap **Trust** if asked.
3. On the iPhone, turn on **Settings → Privacy & Security → Developer Mode**. It restarts. The setting appears once the phone has been connected to Xcode.
4. Open `apps/barakah-ios/Barakah.xcodeproj`.
5. Add your Apple ID in **Xcode → Settings → Accounts**.
6. Under **Signing & Capabilities**, choose your Apple ID team for both targets, **Barakah** and **Widgets**.
7. Pick your iPhone at the top of Xcode and press **Run**.
8. If iOS asks, trust your certificate in **Settings → General → VPN & Device Management**.
9. Open **Barakah** and sign in with your household email and password.

If Xcode says the app's id is taken, change `APP_ID` in `Config.xcconfig`. The widgets follow it.

With a free Apple ID an install lasts 7 days; press **Run** again to renew it.

## Passkeys in the app

iOS lets an app ask for a website's passkeys by itself only with Apple's Associated Domains right, and only a paid Apple Developer account gets that. So the app opens a small page of the website, `/passkey-app.html`, over itself. That page shows iPhone's own passkey sheet and hands the signed answer back. It works with a free Apple ID.

What keeps it safe:

- The server's one-time token never leaves the app. An answer without it signs nobody in.
- The page's answers fit only questions made for the app. The server makes those only on a phone that Barakah has fully signed in on in the last 90 days. So another app that opens the page gets nothing that signs it in.
- That is why each phone needs one sign-in with the password first, and another after a new password or **Sign out of every device**.
- The page adds a passkey only for a request the server itself wrote. So a link from somebody else cannot replace yours.
- It closes when you leave the app, so it is never left open under the lock.
- The page asks the server only whether it wrote the request, and shares no cookies with Safari.

With a paid account, the app can ask by itself. The page no longer opens, passkeys show above the keyboard, and the first sign-in with a password is not needed:

1. In `Config.xcconfig`, change `PASSKEYS_ON_IPHONE = NO` to `YES`. Change it in `scripts/check-project.py` too, which guards it.
2. Build once from Xcode, so it can ask Apple for the new right.
3. Publish the website first: iOS checks `https://barakah.mohammedsufyan.com/.well-known/apple-app-site-association`, which names this app. If the team or `APP_ID` changes, change that file too.

## Links

- `familyledger://daily`, `budget`, `wallets`, `dashboard`, `transactions`, `zakat`, `activity`, `tools`, `more` and `assistant` open a page.
- `familyledger://transactions/invest` opens one list: `expense`, `income` or `invest`. An old link to `fixed` opens the expenses.
- `familyledger://daily/add/expense` opens Daily's form: `expense`, `income` or `transfer`. `familyledger://add/IN/income` does the same in one country.
- `familyledger://open?url=` opens an invite, reset or setup link from an email.

## Working on it

- `python3 scripts/check-project.py` checks the project without Xcode.
- The calculations are the website's own code. After changing them, run `node scripts/build-ios-core.mjs` in `apps/barakah-web`; its tests fail if the app's copy is out of date.
- `scripts/test-daily.sh`, `scripts/test-daily-web.sh`, `scripts/test-share.sh` and `scripts/test-saves.sh` check the app's calculations, secure sharing, and that a save never writes over someone else's newer change, on a Mac. The first also runs `scripts/check-console.mjs`, which fails if the Admin console's words, limits or actions differ from the website's.
- `scripts/test-console.sh light` (or `dark`) opens every Admin console page in a simulator, refusals included, against a made-up service on this Mac. Build the website first.
- In a debug build, `defaults write` of `TestServer` points the simulator at a local test server.
