# Barakah Family Ledger: assessment

Security, monitoring, features and design, scored on **29 December 2026** and checked again on 30 December. It covers the code in this
repository: the website, its server and the iPhone app. What could not be checked is listed too.

## Scores

| Area | Start of this round | Now | What holds it down |
| --- | --- | --- | --- |
| **Security** | 84 | **86** | One server key opens every household. Amounts in spoken answers go to xAI. Someone on a new device, or behind an address others share, can be kept waiting at the Admin console's sign-in |
| **Monitoring** | 70 | **89** | No live alert has been seen arriving, and version names have not been through a real release |
| **Features** | not scored | **90** | Signing in with Google or Apple is built but switched off |
| **Design and screen sizes** | not scored | **88** | The clock can look black on a dark bar in light mode. VoiceOver, the largest text and movement on a phone were not checked |
| **Overall** | not scored | **88** | The points above |

**In short:** no way into another household and no leaked keys were found. The most serious faults were in saving:
in rare timing, a change could be lost or written over. Each one found was fixed, most with a
test that was shown to fail on the old code.

**How to read these numbers.** They were given by a separate AI reviewer that ran the code and was asked to
prove each claim wrong. It is not a paid penetration test by people. Features and design were judged from the
code, test results and a few pictures, so they are less certain. Reports before this one gave 92 to 96, but
those were self-given and missed real weaknesses found here, so the two sets cannot be compared. After these scores
were given, one small fault the reviewer found last (an old console page could put back the AI model) was fixed
as well, and so was the assistant's comparing of years and months in Daily, found by the browser tests. The scores
were left as they were. They were also given before the features under [New since the scores](#new-since-the-scores),
and have not been given again. One change was made by hand on 1 January 2027: Security went from 88 to 86, and Overall
from 89 to 88, because amounts in spoken answers now go to xAI. No reviewer has checked that change.

## How it was done

```mermaid
flowchart LR
  A["🔍 Reviewer attacks<br/>the running code"]:::coral --> B["📋 Findings, each<br/>with its proof"]:::amber
  B --> C["🔧 Fix"]:::blue
  C --> D["🧪 A test that fails<br/>if it comes back"]:::purple
  D --> E["✅ Every check<br/>runs again"]:::teal
  E -->|"looked at again<br/>after each round"| A
  E --> F["📊 Scores"]:::green
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B450A,color:#fff
  classDef coral fill:#B84A33,stroke:#823322,color:#fff
  classDef purple fill:#7656B5,stroke:#533B82,color:#fff
  classDef green fill:#267A4B,stroke:#185232,color:#fff
```

| Check | Result |
| --- | --- |
| Website and server tests | 8,634 tests in 313 files pass, also with the clock in 2027; coverage of the server code is 93% of lines |
| Browser tests at computer, phone and tablet size | 776 pass in Chrome |
| Safari and Firefox | 343 pass in Safari's engine, 331 in Firefox |
| iPhone rules | 2,787 checks pass; the app builds |
| iPhone saving | 72 checks of the app's own saving code against a stand-in server pass |
| Website and iPhone compared | The same answer for 585,674 figures in 1,000 made-up books |
| Questions to the assistant | 19,205 written questions, checked against sums made apart from the app. Every normal run asks a sample of them, and the sample passes |
| Roles, sharing and access | 110 made-up households for roles and sharing, and 100 for the Barakah admin's access, checked against rules written apart from the app |
| Known weaknesses in packages (`npm audit`) | 0 |
| Unsafe code patterns (semgrep, 92 rules) | 0 |
| Unsafe Python (Bandit) | 0 |
| Known holes in the server image (Trivy, critical and high, with a fix) | 0, after moving to a newer Node 22 image (18 before) |
| Leaked keys (gitleaks) | 0 |
| Pictures and films | Every picture, and five moments of each clip: up to date, with made-up people and amounts only |

## New since the scores

| What | How it is held | Tests |
| --- | --- | --- |
| **Contributor**, a fourth role: their own Daily counts in Family, and they look at Family without changing it | One list of rights, `src/roles.js`; the server checks the role on every request | `contributor`, `roleShareMatrix`, `routeMatrix` |
| **Sharing one's own Daily** with chosen people or everyone, to view or to edit | Only the person can choose; private wallets are left out on the server | `dailyShare`, `dailySharePeople`, `roleShareMatrix` |
| **Access for the Barakah admin** to Family and Zakat, or one Daily, always given by the household | Checked at each look and again before each save. Editing always has an end; looking without an end needs a passkey or authenticator | `grantTimes`, `grantMatrix`, `accessReview` |
| **Limits** in one place, shown before people join | The server refuses what is over them and says which one | `bigHouseholds` |
| **Exchange rates** for each year, set and frozen by the household's owner only | Rates in anyone else's save are put back | `bigHouseholds`, `yearRates`, `accessReview` |
| **Import** of Barakah's own exports, and of files from banks, other apps and spreadsheets | What cannot be read is left out and shown, never guessed | `dailyRoundTrip`, `dailyImportFiles`, `bankColumns` |
| **Zakat's own tab**, and freezing a finished Zakat year | Only the household's owner can freeze or free a year. A frozen year is a complete copy, so later changes elsewhere cannot move it | `zakatFreeze`, `zakatPlace`, `zakatRules` |
| **Zakat from 2027** counts what people have, less new money if the household leaves it out, and debts | Only after each person says yes, and only totals for each country: no account, name or transaction, and nothing private. The server alone writes them. Years up to 2026 and frozen years do not move | `zakatMoney`, `zakatSavings`, `zakatPrivacy` |
| **Investment wallets**: money put in, worth now, cash and gain or loss | A gain never counts as income. Worth from a private wallet stays out of Family, and goes when its person leaves | `dailyInvesting`, `familyInvest`, `familyInvestPrivacy` |
| **A shared file** is shown before it is saved | It is opened on the person's own device; the key stays in the link and out of the page | `shares`, e2e `sharedFile`, `secureShare` |
| **Error reports** | The key of a shared link, which is part of its address, could be in a speed report on some visits. Addresses are now cleaned in every kind of report before it is sent | `scrub`, `sentrySetup` |
| **Currencies and rates** on a page of their own, and **page colours** | The same rights and figures as before; colours are kept readable by the app | `ratesPage`, `pageColors` |
| **Your own rate on a transfer** between two currencies, with the fee apart | Kept as the two amounts that really left and arrived; the fee is an expense of its own | `transferRate` |
| **The assistant** plans ahead, understands more wordings and keeps to Barakah | Figures are worked out on the server; members' names and most amounts are hidden from the AI service | `assistantMany1` to `assistantMany8`, `assistantThousand`, `assistantOffTopic`, `assistantReword` |

## The last review rounds

```mermaid
flowchart LR
  R["🔍 Last rounds"]:::coral --> A["🗝️ Access<br/>grants, sharing,<br/>sign-in"]:::purple
  R --> M["💰 Figures<br/>Family, rates,<br/>imports"]:::blue
  R --> Q["💬 Assistant<br/>wording and<br/>privacy"]:::amber
  A --> F["🔧 Fixed, each<br/>with a test"]:::teal
  M --> F
  Q --> F
  Q -->|"unusual wordings"| O["⚠️ Still open"]:::coral
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B450A,color:#fff
  classDef coral fill:#B84A33,stroke:#823322,color:#fff
  classDef purple fill:#7656B5,stroke:#533B82,color:#fff
```

This list is what the code and its tests show.

| Finding | Status |
| --- | --- |
| A server from before the new kinds of access would have read any grant as leave to see the yearly totals | **Fixed.** To that server the new grants are already over |
| Access given by an owner could come back if the household later returned to them | **Fixed.** A handover ends it for good |
| A line in Family could tell the Barakah admin whose Daily it came from | **Fixed.** The console gets a code for each line, good for that grant only |
| Someone allowed to edit a Daily could be told the country of a private wallet | **Fixed.** Only its own person is told. Countries, categories, groups and limits that only a private wallet uses are left out too |
| The list of changes could name a private wallet after it was deleted | **Fixed** |
| A save with an empty or broken year could clear that year and its rate | **Fixed.** Refused, for the owner as well |
| Today's rate in a finished year looked like that year's own | **Fixed.** It is shown as close until the owner types one |
| A password reset link sent earlier still worked after the password was changed or the person signed out everywhere | **Fixed.** All of them end |
| Signing out other devices also signed out the device that asked | **Fixed** |
| Totals stayed in Family after their entries were deleted or moved in Daily | **Fixed.** They go too, and never lines typed by hand or another person's |
| With many people saving at once, a Daily could miss its turn to update Family | **Fixed.** It waits and tries again, and the person is told if it still could not |
| Family's list of changes kept its oldest 200 lines, not its newest | **Fixed** |
| A question about something other than Barakah could reach the AI service | **Fixed** for the kinds it knows: they are turned away first |
| An answer with an amount, a date or a member's name could be sent to the voice service to be read out | **Changed by the owner's choice, 1 January 2027.** It was kept back before. Now Grok's voice says every answer, so the short spoken answer goes to xAI with its amounts and dates. Members' names, emails, phone and account numbers are taken out first, and the full answer is not sent. What a person says aloud is still sent as sound. Typed questions are as before |
| Some amounts, and the names a household uses for its members, could still be in a question sent to the AI service | **Fixed** for the forms found: bare numbers, numbers in words and shown names are hidden. A name written in another script than the one saved is not recognised |
| A very large request was read in full before the sender was known | **Fixed.** Each address has its own size limit, and sign-in is checked before anything over 64 KB is read |
| When more Zakat was paid than due, the assistant did not say that nothing was left | **Fixed.** It says so, and how much more was paid |
| In the first days of a year the assistant stopped at "I couldn't find that" | **Fixed.** It says this year has nothing yet, then gives the latest year that has it, by name |
| "Has my rent gone up?" kept the server busy for up to 49 seconds, for everyone, when a household had one year of records | **Fixed** in 1.0.4, in both places it could start. Over 20,000 questions are asked of such a household on every run |
| New rules for everyday questions answered with a confident figure when they had read only part of the question, such as a shop that was not there | **Fixed** before they were released. A rule now answers only when it has used every word, and each case has a test |
| On the iPhone, a chart in an answer could show an amount that belonged to another list in the same answer | **Fixed** in 1.0.4. The name and the amount must both match |
| A wallet made private would have stayed in the Zakat totals of earlier years | **Fixed** before it was released, in 1.0.5 |
| A frozen Zakat year from 2027 would have kept members' ids beside their totals, also after they left | **Fixed** before it was released. The copy does not say whose totals are whose |
| A save from an older app could drop the price typed for gold and the grams bought this year | **Fixed** before it was released, where the older app has not changed the weight's figures. If it has, both must be typed again |
| Gold bought entirely this year disappeared from the page, and would not have counted the year after | **Fixed** before it was released |
| On a phone, the Assistant button lost its name for screen readers after scrolling | **Fixed** |

### The assistant, plainly

- A sample of 19,205 written questions passes on every run. They are part of the app's own tests, so they do not show how it does with new wordings.
- **Blind test of 200 new questions, 31 December, with "Understand me better" off:** 43 right, 126 honest ("I can't tell", or a question back) and **31 wrong**. The aim was 20 wrong at most, so it did not pass. 7 of its 20 cards were wrong as well. The version before this one, on another set of 200, had 34 right, 47 honest and 119 wrong.
- **The same 200 with it on:** 103 right, 56 honest, **41 wrong**. A stand-in played the AI service, so the real one may do better or worse. It understands far more and also gets more wrong, so it stays off for everyone.
- **Changes only, a last separate check of 150 new messages with the service on:** 77 cards, 13 of them wrong, **9 in a way that matters**, such as money in saved as money out. Every card waits for a yes, but a person can miss that on a card. So **adding and changing by asking is switched off in this release**: no card is made, and one left waiting cannot be saved.
- So **unusual wordings still go wrong**, and it often says it did not understand. When a question is read another way, the answer shows how it was read. It only answers for now: it cannot change anything.

## Security: 86

| Finding | Status |
| --- | --- |
| Inventing sign-in tokens could push real limits out of the database | **Fixed.** Limits someone has reached are the last to go, and each visitor has a limit of their own |
| A stolen session could guess the password quietly from many addresses | **Fixed.** 20 wrong tries in 15 minutes for the person, each recorded; 6 send an alert |
| With the password known, sign-in codes could be guessed without end | **Fixed.** 10 wrong codes in 15 minutes, 100 tries a day |
| Backup codes were short | **Fixed.** 80 random bits. The first version of this fix did not fit its boxes, which would have locked people out; found in review, fixed, and now tested by typing |
| The code used to turn on an authenticator worked once more | **Fixed** |
| Links sent by a former owner stayed open after a household changed hands | **Fixed.** They end at the handover |
| One long text could keep a server busy for 7 seconds | **Fixed.** Text is cut first, and every pattern has an end |
| Without its limited database role, the server would skip the row rules | **Fixed.** Requests are refused and an alert is sent |
| Amounts in many currencies and scripts reached the assistant's model | **Mostly fixed.** Amounts in words in the app's languages, and small bare numbers in talk of spending, are now hidden, and amounts spelled out in words are read on our own server. A number that looks like a day or a count, a lone number word ("पचास दिए") and a misspelled one can still be sent |
| The checks used other people's code by a name that can be moved | **Fixed.** Exact commits, with monthly update requests |
| Behind Cloudflare, people were counted by Cloudflare's shared addresses, so one could make others wait at sign-in | **Fixed.** Found after publishing, on 30 December. The visitor's own address is counted, and a made-up one is ignored |
| One server key opens every household | **Open, by design.** Whoever controls the server and its secrets could read the data. It is not end-to-end encrypted; that is planned, not built |
| Amounts in spoken answers go to xAI, which makes the voice | **Open, by the owner's choice,** so that one voice says everything. People are told in the Guide and in the notice under Understand me better. Typing keeps amounts from it |
| Anyone could block the Barakah admin's sign-in to the console | **Mostly fixed.** A device the Barakah admin has used before has a limit of its own. A new device can still be kept waiting for a while, but nobody gets in that way |

## Monitoring: 89

| Finding | Status |
| --- | --- |
| With the database down, the alert was lost with it, and people saw "too many tries" | **Fixed.** Counted in memory: one alert per outage, and an honest 503 |
| A database that went silent left every page waiting, with no alert | **Fixed.** Given up after 5 to 10 seconds; the health check gives up on the database after 6 |
| Alerts could be cut off when the server paused | **Fixed.** Answers wait for security, outage and server error alerts to be sent |
| One fault could send the same alert many times | **Fixed.** Once in 10 minutes |
| Error reports did not say which version they came from | **Fixed.** They name the exact published version. Not yet seen in a real release |

## Features: 90

| Finding | Status |
| --- | --- |
| Shared files over about 1.5 MB were refused | **Fixed.** Up to 3 MB |
| "2 lakh 50 thousand" was read as two amounts | **Fixed.** 250,000 |
| "5 500 rupees" could be drafted as 500 | **Fixed.** The person is asked for the amount |
| "Compare the last two years" could list the latest transactions when asked on the Daily page or in a live call | **Fixed.** Years and months are set side by side, with a chart, and Family answers for years from before the Daily |
| A spoken turn was counted after it was paid for | **Fixed.** Counted first, and given back if it fails |

### Saving

| Finding | Status |
| --- | --- |
| A change made while the last one was still being saved could be lost | **Fixed** on the website |
| A save that failed was not tried again | **Fixed.** The website tries again by itself, and warns before the page is closed |
| An edit right after confirming an assistant card could write over what the assistant saved | **Fixed** on the website |
| After Daily sharing was changed, the next edit could write over something added on another device | **Fixed** on both |
| Bringing in one year from Excel could write over a newer change in another year | **Fixed** on the iPhone |
| After a late save, the iPhone could keep an old copy and save it over newer changes | **Fixed** |
| A receipt just added on another device could be removed by an older save | **Fixed** |
| An Admin console page left open could undo a newer setting, such as a pause | **Fixed.** Only what was changed is saved |
| A new owner who opened their start link in the iPhone app was left on a web page | **Fixed** |

## Design and screen sizes: 88

The browser tests cover computer, phone and tablet sizes, in light and dark, with accessibility checks on the
main pages. The tests that matter most also run in Safari and Firefox. An iPhone app with the same rules is compared with the website figure by figure.

## Not checked

- The live settings of Google Cloud, Neon, Sentry and Slack in full, and a real alert arriving.
- The iPhone app by hand on a real phone in this round. Its review is not finished, and neither is the check with VoiceOver, the largest text and movement.
- The assistant with unseen questions after the latest fixes, and with the real AI services.
- The iPhone checks run on a Mac by hand, not on GitHub.

## Next

1. After publishing, send a real test alert and see it arrive.
2. Give each household a key of its own, so one key no longer opens all of them.
3. Build end-to-end encryption, so the server no longer holds a key that opens the records.
4. Finish the iPhone review, with VoiceOver and the largest text.
5. Ask the assistant a new blind set of questions, with the real AI service.
6. Ask an outside person to test the security before inviting households beyond people you know.

What is and is not protected is in the [README](../README.md#security). How it works is in
[Architecture](./ARCHITECTURE.md).
