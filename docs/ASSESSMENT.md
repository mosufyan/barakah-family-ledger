# Barakah Family Ledger: assessment

Security, monitoring, features and design, scored on **29 December 2026** and checked again on 30 December. It covers the code in this
repository: the website, its server and the iPhone app. What could not be checked is listed too.

## Scores

| Area | Start of this round | Now | What holds it down |
| --- | --- | --- | --- |
| **Security** | 84 | **88** | One server key opens every household. Someone on a new device, or behind an address others share, can be kept waiting at the App console's sign-in |
| **Monitoring** | 70 | **89** | No live alert has been seen arriving, and version names have not been through a real release |
| **Features** | not scored | **90** | Signing in with Google or Apple is built but switched off |
| **Design and screen sizes** | not scored | **88** | The clock can look black on a dark bar in light mode. VoiceOver, the largest text and movement on a phone were not checked |
| **Overall** | not scored | **89** | The points above, and the Safari and Firefox checks have not yet run on GitHub |

**In short:** no way into another household and no leaked keys were found. The most serious faults were in saving:
in rare timing, a change could be lost or written over. Each one found was fixed, most with a
test that was shown to fail on the old code.

**How to read these numbers.** They were given by a separate AI reviewer that ran the code and was asked to
prove each claim wrong. It is not a paid penetration test by people. Features and design were judged from the
code, test results and a few pictures, so they are less certain. Reports before this one gave 92 to 96, but
those were self-given and missed real weaknesses found here, so the two sets cannot be compared. After these scores
were given, one small fault the reviewer found last (an old console page could put back the AI model) was fixed
as well, and so was the assistant's comparing of years and months in Daily, found by the browser tests. The scores
were left as they were.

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
| Website and server tests | 3,670 tests in 226 files pass; coverage of the server code is 88% of lines |
| Browser tests at computer, phone and tablet size | 593 pass in Chrome |
| Safari and Firefox | 289 pass in Safari's engine, 277 in Firefox |
| iPhone rules | 1,336 checks pass; the app builds |
| iPhone saving | 14 checks of the app's own saving code against a stand-in server pass |
| Website and iPhone compared | The same answer for 368,283 figures in 1,000 made-up books |
| Known weaknesses in packages (`npm audit`) | 0 |
| Unsafe code patterns (semgrep, 92 rules) | 0 |
| Unsafe Python (Bandit) | 0 |
| Known holes in the server image (Trivy, critical and high, with a fix) | 0, after moving to a newer Node 22 image (18 before) |
| Leaked keys (gitleaks) | 0 |
| Pictures and films | Every picture, and five moments of each clip: up to date, with made-up people and amounts only |

## Security: 88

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
| One server key opens every household | **Open, by design.** Whoever controls the server and its secrets could read the data |
| Anyone could block the App owner's sign-in to the console | **Mostly fixed.** A device the App owner has used before has a limit of its own. A new device can still be kept waiting for a while, but nobody gets in that way |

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
| An App console page left open could undo a newer setting, such as a pause | **Fixed.** Only what was changed is saved |
| A new owner who opened their start link in the iPhone app was left on a web page | **Fixed** |

## Design and screen sizes: 88

The browser tests cover computer, phone and tablet sizes, in light and dark, with accessibility checks on the
main pages. The tests that matter most also run in Safari and Firefox. An iPhone app with the same rules is compared with the website figure by figure.

## Not checked

- The live settings of Google Cloud, Neon, Sentry and Slack in full, and a real alert arriving.
- The iPhone app by hand on a real phone in this round: VoiceOver, the largest text and movement.
- The iPhone checks run on a Mac by hand, not on GitHub.

## Next

1. After publishing, send a real test alert and see it arrive.
2. Give each household a key of its own, so one key no longer opens all of them.
3. Check the iPhone app with VoiceOver and the largest text.
4. Ask an outside person to test the security before inviting households beyond people you know.

What is and is not protected is in the [README](../README.md#security). How it works is in
[Architecture](./ARCHITECTURE.md).
