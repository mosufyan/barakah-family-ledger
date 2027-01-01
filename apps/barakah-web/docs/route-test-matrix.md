# Route test matrix

Every API route, who may call it, and the tests that hold it to that. Who may call each route comes
from `tests/helpers/routeTable.js`, which `tests/routeMatrix.test.js` checks against the files in `api/`:
a new route fails the tests until it is listed there and here. The columns are kept by hand. The last one
names the tests that call the route's own code. "(source)" means the test only reads the code as text, and
"(its limits)" that it checks the numbers the route uses, without calling it.

"yes" means allowed. A number is the status the route must answer instead, with a plain message,
changing nothing. "Own Daily only" means Family is refused with 403. "Barakah admin" is the console sign-in (`fl_app`); a household sign-in never counts there,
and the console sign-in never counts on a household route.

## What every route is tested for

These run on every route and method, by sweeping `api/`:

| Case | Expected | Test |
| --- | --- | --- |
| Signed out, a made-up session, a broken cookie, a made-up console cookie | 401 | `routeMatrix` "without a sign-in" |
| An expired console session | 401 | `routeMatrix` |
| Viewer or contributor writing to Family, editor doing the owner's work, a household member on Admin console routes | 403 / 401 | `routeMatrix` "the wrong role" |
| The Barakah admin's console sign-in on a household route | 401 | `routeMatrix` |
| A paused person | 423 | `routeMatrix` |
| Another household's ids in the address and the body, for owner, editor, contributor and viewer | nothing shown, nothing changed | `householdIsolation` |
| POST/PUT/DELETE from another site, a look-alike host, another port, `null`, a foreign Referer, no Origin | 403 | `routeMatrix` "a request from another site" |
| Broken JSON, empty body, lists, words, deep nesting, bytes that are not UTF-8, prototype tricks; every field set to an over-long word, negative, zero, huge, `NaN`, `Infinity`, objects, lists, `true`, `null`, impossible dates, markup and NUL | 4xx with a plain message, never 5xx, nothing changed | `routeMatrix` "broken input" |
| A body far too large: 26 MB for Family and Daily, which may send up to 25 MB, and 4 MB for the rest | 400 / 413 | `routeMatrix` |
| Strange addresses (over-long, broken percent codes, `[]` keys) on every GET | never 5xx | `routeMatrix` |
| A NUL character in the address | 400 | `routeMatrix`, `routeBugs` |
| Each route's rate limit reached | 429, a plain message with the wait | `routeRateLimits` |
| Ledger 60 saves a minute per person, Daily 60 a minute | the 61st is 429 | `routeRateLimits` |
| Every 429 | a `Retry-After` header in whole seconds | `routeRateLimits` |
| Every table is under a household rule, or is listed with the reason it cannot be; the app's database role has only the rights the code uses | another household's rows are never read or changed | `householdRowsEverywhere` |

Saves at the same moment (`routeWrites`, with `concurrentSaves`, `ledgerConcurrency`, `daily`, `dailyShare`, `bigHouseholds`):
two saves from one version (one 200, one 409 with the stored version), ten people merging and saving
again (every change kept), a delete and an edit of the same line, ten Daily saves from one version,
two role changes, a role change with a removal, the same person invited three times, two people joining
with one invite, a revoke with a join, receipts past the per-transaction limit, two settings changes.

A few routes answer the same whatever the body says (sign out, test alert, connection test, a new form
question, first-setup email that never says whether the address is the owner's); settings save only the
values that are valid and answer with what is kept; voice, the console's assistant and first setup answer
503 with a plain message where their outside service is not set up. Each one is listed, with why, in
`tests/routeMatrix.test.js`. Routes without a rate limit are listed, with why, in `tests/routeRateLimits.test.js`.

Roles, sharing and access are also walked as a whole: `roleShareMatrix` (110 made-up households, every role and way to
share a Daily), `grantMatrix` (100 households, every length of access for the Barakah admin) and `contributor`. `yearRates`,
`fixedRates` and `newYear` hold the rules for a year's exchange rate, `bigHouseholds` that only the owner may change one.

## Routes

| Route | Method | Signed out | Viewer | Contributor | Editor | Owner | Barakah admin | Feature tests (besides the sweeps) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/api/access-request` | GET | 401 | 403 | 403 | 403 | yes | 401 | `appStarts`, `personal`, `personalPhaseB` |
| `/api/access-request` | POST | yes | yes | yes | yes | yes | yes | `accessRequest`, `accessRequestPolicy (its limits)` |
| `/api/access-request/challenge` | POST | yes | yes | yes | yes | yes | yes | `healthUptime`, `accessChallengePolicy (its limits)` |
| `/api/access-request/review` | POST | 401 | 403 | 403 | 403 | yes | 401 | `inviteEmailWarning`, `personalPhaseB` |
| `/api/activity` | GET | 401 | yes | yes | yes | yes | 401 | `activity`, `grantTimes`, `passkeys`, `personalPhaseB`, `rateLimitCookiePolicy (source)` |
| `/api/assistant/ask` | POST | 401 | yes | yes | yes | yes | 401 | `assistantChips`, `assistantDaily`, `assistantFollowUp`, `assistantThousand`, `routeBugs`, `assistantMany1` to `assistantMany8` |
| `/api/assistant/draft` | POST | 401 | yes | yes | yes | yes | 401 | `assistantDaily`, `householdIsolation` |
| `/api/assistant/draft/cancel` | POST | 401 | yes | yes | yes | yes | 401 | `assistantChips`, `routeFlows` |
| `/api/assistant/draft/confirm` | POST | 401 | yes | yes | yes | yes | 401 | `assistantChips`, `assistantDaily`, `assistantThousand`, `routeFlows`, `voiceRoutes` |
| `/api/assistant/live/escalate` | POST | 401 | yes | yes | yes | yes | 401 | `routeFlows` |
| `/api/assistant/live/session` | GET | 401 | yes | yes | yes | yes | 401 | `routeFlows` |
| `/api/assistant/live/session` | POST | 401 | yes | yes | yes | yes | 401 | `routeFlows` |
| `/api/assistant/status` | GET | 401 | yes | yes | yes | yes | 401 | `routeFlows` |
| `/api/assistant/voice/realtime-log` | POST | 401 | yes | yes | yes | yes | 401 | `voiceRoutes`, `assistantVoiceRealtime (source)` |
| `/api/assistant/voice/realtime-session` | POST | 401 | yes | yes | yes | yes | 401 | `voiceRoutes`, `assistantVoiceRealtime (source)` |
| `/api/assistant/voice/realtime-tool` | POST | 401 | yes | yes | yes | yes | 401 | `voiceRoutes`, `assistantVoiceRealtime (source)` |
| `/api/assistant/voice/turn` | POST | 401 | yes | yes | yes | yes | 401 | `assistantVoiceTurn` |
| `/api/auth/apple/callback` | GET | yes | yes | yes | yes | yes | yes | `routeMatrix (turned off)` |
| `/api/auth/apple/callback` | POST | yes | yes | yes | yes | yes | yes | `routeMatrix (turned off)` |
| `/api/auth/apple/start` | GET | yes | yes | yes | yes | yes | yes | `oauthDisabled`, `routeMatrix (turned off)` |
| `/api/auth/avatar` | POST | 401 | yes | yes | yes | yes | 401 | `apiAuthCsrf`, `rateLimitCookiePolicy (source)` |
| `/api/auth/avatar` | DELETE | 401 | yes | yes | yes | yes | 401 | `apiAuthCsrf`, `rateLimitCookiePolicy (source)` |
| `/api/auth/bootstrap` | GET | yes | yes | yes | yes | yes | yes | `bootstrap`, `rateLimitCookiePolicy (source)` |
| `/api/auth/bootstrap` | POST | yes | yes | yes | yes | yes | yes | `bootstrap`, `routeBugs`, `rateLimitCookiePolicy (source)` |
| `/api/auth/bootstrap/start` | POST | yes | yes | yes | yes | yes | yes | `routeFlows` |
| `/api/auth/change-password` | POST | 401 | yes | yes | yes | yes | 401 | `assessmentFixes`, `changePassword`, `knownDevice`, `passkeys`, `signOutEverywhere` |
| `/api/auth/confirm` | POST | 401 | yes | yes | yes | yes | 401 | `assessmentFixes`, `confirmMember` |
| `/api/auth/forgot-password` | POST | yes | yes | yes | yes | yes | yes | `apiAuthCsrf`, `routeBugs`, `forgotPasswordPolicy (source)` |
| `/api/auth/google/callback` | GET | yes | yes | yes | yes | yes | yes | `routeMatrix (turned off)` |
| `/api/auth/google/start` | GET | yes | yes | yes | yes | yes | yes | `oauthDisabled`, `routeMatrix (turned off)` |
| `/api/auth/login` | POST | yes | yes | yes | yes | yes | yes | `apiAuthCsrf`, `knownDevice`, `passkeys`, `personal`, `personalPhaseB`, `routeBugs`, `loginPolicy (its limits)` |
| `/api/auth/logout-all` | POST | 401 | yes | yes | yes | yes | 401 | `knownDevice`, `passkeys`, `signOutEverywhere`, `rateLimitCookiePolicy (source)` |
| `/api/auth/logout` | POST | yes | yes | yes | yes | yes | yes | `apiAuthCsrf` |
| `/api/auth/me` | GET | yes | yes | yes | yes | yes | yes | `grantTimes`, `grants`, `passkeys`, `sealRest` |
| `/api/auth/mfa/disable` | POST | 401 | yes | yes | yes | yes | 401 | `mfaDisable`, `mfaChallengePolicy (source)`, `rateLimitCookiePolicy (source)` |
| `/api/auth/mfa/enable` | POST | 401 | yes | yes | yes | yes | 401 | `assessmentFixes`, `sealRest`, `rateLimitCookiePolicy (source)` |
| `/api/auth/mfa/recovery-codes` | POST | 401 | yes | yes | yes | yes | 401 | `mfaDisable`, `vault` |
| `/api/auth/mfa/setup` | POST | 401 | yes | yes | yes | yes | 401 | `assessmentFixes`, `sealRest`, `rateLimitCookiePolicy (source)` |
| `/api/auth/mfa/verify` | POST | yes | yes | yes | yes | yes | yes | `assessmentFixes`, `databaseOutage`, `knownDevice`, `mfaGuessLimit`, `sealRest`, `vault`, `mfaChallengePolicy (source)` |
| `/api/auth/passkeys` | DELETE | 401 | yes | yes | yes | yes | 401 | `passkeys` |
| `/api/auth/passkeys` | GET | 401 | yes | yes | yes | yes | 401 | `passkeys` |
| `/api/auth/passkeys` | PUT | 401 | yes | yes | yes | yes | 401 | `passkeys` |
| `/api/auth/passkeys/add` | POST | 401 | yes | yes | yes | yes | 401 | `passkeys` |
| `/api/auth/passkeys/save` | POST | 401 | yes | yes | yes | yes | 401 | `passkeys` |
| `/api/auth/passkeys/sign-in` | POST | yes | yes | yes | yes | yes | yes | `passkeys` |
| `/api/auth/passkeys/app-page` | POST | yes | yes | yes | yes | yes | yes | `passkeys` |
| `/api/auth/passkeys/sign-in-options` | POST | yes | yes | yes | yes | yes | yes | `passkeys` |
| `/api/auth/providers` | GET | yes | yes | yes | yes | yes | yes | `providers` |
| `/api/auth/register` | POST | yes | yes | yes | yes | yes | yes | `apiAuthCsrf`, `passkeys`, `personal`, `personalPhaseB`, `routeWrites`, `rateLimitCookiePolicy (source)` |
| `/api/auth/reset-password` | POST | yes | yes | yes | yes | yes | yes | `apiAuthCsrf`, `passkeys`, `personal`, `personalPhaseB`, `rateLimitCookiePolicy (source)` |
| `/api/console/access` | GET | 401 | 401 | 401 | 401 | 401 | yes | `grantMatrix`, `grantTimes` |
| `/api/console/access` | POST | 401 | 401 | 401 | 401 | 401 | yes | `grantMatrix`, `grantTimes` |
| `/api/console/daily` | GET | 401 | 401 | 401 | 401 | 401 | yes (only with a grant) | `grantMatrix`, `grantTimes` |
| `/api/console/daily` | POST | 401 | 401 | 401 | 401 | 401 | yes (only with a grant) | `grantMatrix`, `grantTimes` |
| `/api/console/family` | GET | 401 | 401 | 401 | 401 | 401 | yes (only with a grant) | `accessReview`, `grantMatrix`, `grantTimes` |
| `/api/console/family` | POST | 401 | 401 | 401 | 401 | 401 | yes (only with a grant) | `accessReview`, `grantMatrix`, `grantTimes` |
| `/api/console/ask` | POST | 401 | 401 | 401 | 401 | 401 | yes | `consoleAssistant` |
| `/api/console/assistant` | GET | 401 | 401 | 401 | 401 | 401 | yes | `appOwnerAssistant`, `consoleOnlyChanged` |
| `/api/console/assistant` | PUT | 401 | 401 | 401 | 401 | 401 | yes | `appOwnerAssistant`, `consoleOnlyChanged` |
| `/api/console/assistant` | POST | 401 | 401 | 401 | 401 | 401 | yes | `appOwnerAssistant` |
| `/api/console/authenticator` | GET | 401 | 401 | 401 | 401 | 401 | yes | `consoleAuthenticator` |
| `/api/console/authenticator` | POST | 401 | 401 | 401 | 401 | 401 | yes | `consoleAuthenticator`, `consoleKnownDevice` |
| `/api/console/become` | GET | 401 | 403 | 403 | 403 | yes | 401 | `appOwner` |
| `/api/console/become` | POST | 401 | 403 | 403 | 403 | first household's owner, with an authenticator | 401 | `appOwner`, `consoleAuthenticator`, `consoleKnownDevice` |
| `/api/console/health` | GET | 401 | 401 | 401 | 401 | 401 | yes | `consoleHealth` |
| `/api/console/health` | POST | 401 | 401 | 401 | 401 | 401 | yes | `consoleHealth` |
| `/api/console/household` | GET | 401 | 401 | 401 | 401 | 401 | yes | `appOwnerAssistant`, `consoleActions`, `consoleOnlyChanged`, `personalPhaseB` |
| `/api/console/household` | POST | 401 | 401 | 401 | 401 | 401 | yes | `appOwnerAssistant`, `consoleActions`, `consoleOnlyChanged`, `passkeys` |
| `/api/console/households` | GET | 401 | 401 | 401 | 401 | 401 | yes | `consoleFacts`, `grantMatrix`, `grantTimes` |
| `/api/console/log` | GET | 401 | 401 | 401 | 401 | 401 | yes | `consoleFacts`, `routeBugs` |
| `/api/console/login` | POST | yes | yes | yes | yes | yes | yes | `appOwner`, `consoleAuthenticator`, `consoleKnownDevice` |
| `/api/console/logout` | POST | yes | yes | yes | yes | yes | yes | `appOwner`, `consoleKnownDevice` |
| `/api/console/me` | GET | 401 | 401 | 401 | 401 | 401 | yes | `appOwner`, `consoleAuthenticator` |
| `/api/console/money` | GET | 401 | 401 | 401 | 401 | 401 | yes (only with the household's grant) | `grantMatrix`, `grantTimes`, `grants` |
| `/api/console/requests` | GET | 401 | 401 | 401 | 401 | 401 | yes | `appStarts`, `personalPhaseB` |
| `/api/console/requests` | POST | 401 | 401 | 401 | 401 | 401 | yes | `appStarts`, `personalPhaseB` |
| `/api/console/starts` | GET | 401 | 401 | 401 | 401 | 401 | yes | `appStarts`, `personalPhaseB` |
| `/api/console/starts` | POST | 401 | 401 | 401 | 401 | 401 | yes | `appStarts` |
| `/api/console/starts` | DELETE | 401 | 401 | 401 | 401 | 401 | yes | `appStarts` |
| `/api/console/totals` | GET | 401 | 401 | 401 | 401 | 401 | yes | `consoleFacts` |
| `/api/daily` | GET | 401 | yes | yes | yes | yes | 401 | `accessReview`, `assistantThousand`, `bigHouseholds`, `contributor`, `daily`, `dailyShare`, `dailySharePeople`, `dailySync`, `dailySyncRates`, `grantMatrix`, `personalPhaseB`, `roleShareMatrix`, `routeWrites` |
| `/api/daily` | PUT | 401 | yes | yes | yes | yes | 401 | `accessReview`, `assistantThousand`, `bigHouseholds`, `contributor`, `daily`, `dailyShare`, `dailySharePeople`, `dailySync`, `dailySyncRates`, `receipts`, `roleShareMatrix`, `routeWrites` |
| `/api/daily` | POST | 401 | yes | yes | yes | yes | 401 | `accessReview`, `contributor`, `dailyShare`, `dailySharePeople`, `roleShareMatrix` |
| `/api/grant` | GET | 401 | yes | yes | yes | yes | 401 | `grantMatrix`, `grantTimes`, `grants` |
| `/api/grant` | POST | 401 | own Daily only | own Daily only | own Daily only | yes | 401 | `grantMatrix`, `grantTimes`, `grants`, `routeBugs` |
| `/api/grant` | DELETE | 401 | own Daily only | own Daily only | own Daily only | yes | 401 | `grantMatrix`, `grantTimes`, `grants` |
| `/api/handover` | GET | 401 | yes | yes | yes | yes | 401 | `consoleActions` |
| `/api/handover` | DELETE | 401 | 403 | 403 | 403 | yes | 401 | `consoleActions` |
| `/api/health` | GET | yes | yes | yes | yes | yes | yes | `databaseOutage`, `healthUptime`, `silentDatabase` |
| `/api/invite` | POST | yes | yes | yes | yes | yes | yes | `apiAuthCsrf`, `personal`, `personalPhaseB`, `rateLimitCookiePolicy (source)` |
| `/api/invites` | GET | 401 | 403 | 403 | 403 | yes | 401 | `personal`, `personalPhaseB`, `routeWrites`, `rateLimitCookiePolicy (source)` |
| `/api/invites` | POST | 401 | 403 | 403 | 403 | yes | 401 | `contributor`, `inviteEmailWarning`, `personal`, `personalPhaseB`, `roleShareMatrix`, `routeWrites`, `rateLimitCookiePolicy (source)` |
| `/api/invites` | DELETE | 401 | 403 | 403 | 403 | yes | 401 | `routeWrites`, `rateLimitCookiePolicy (source)` |
| `/api/ledger` | GET | 401 | yes | yes | yes | yes | 401 | `accessReview`, `appOwner`, `bigHouseholds`, `contributor`, `householdIsolation`, `ledgerYearOwner`, `roleShareMatrix`, `routeBugs`, `routeWrites`, `ledgerConcurrency (source)`, `rateLimitCookiePolicy (source)` |
| `/api/ledger` | PUT | 401 | 403 | 403 | yes | yes | 401 | `accessReview`, `bigHouseholds`, `contributor`, `grantMatrix`, `ledgerYearOwner`, `push`, `roleShareMatrix`, `routeBugs`, `routeWrites`, `ledgerConcurrency (source)`, `rateLimitCookiePolicy (source)` |
| `/api/members` | GET | 401 | yes | yes | yes | yes | 401 | `consoleActions`, `contributor`, `householdPause`, `personal`, `personalPhaseB`, `routeWrites`, `signOutEverywhere`, `mfaChallengePolicy (source)`, `rateLimitCookiePolicy (source)` |
| `/api/members` | POST | 401 | 403 | 403 | 403 | yes | 401 | `contributor`, `passkeys`, `roleShareMatrix`, `routeBugs`, `routeWrites`, `signOutEverywhere`, `vault`, `mfaChallengePolicy (source)`, `rateLimitCookiePolicy (source)` |
| `/api/members` | DELETE | 401 | 403 | 403 | 403 | yes | 401 | `contributor`, `grantMatrix`, `passkeys`, `roleShareMatrix`, `routeWrites`, `mfaChallengePolicy (source)`, `rateLimitCookiePolicy (source)` |
| `/api/owner/assistant/close` | POST | 401 | 403 | 403 | 403 | yes | 401 | `routeFlows` |
| `/api/owner/assistant/delete` | POST | 401 | 403 | 403 | 403 | yes | 401 | `routeFlows` |
| `/api/owner/assistant/policy` | GET | 401 | 403 | 403 | 403 | yes | 401 | `appOwnerAssistant`, `routeWrites` |
| `/api/owner/assistant/policy` | PUT | 401 | 403 | 403 | 403 | yes | 401 | `appOwnerAssistant`, `assistantPolicyApi`, `routeWrites` |
| `/api/owner/assistant/reply` | POST | 401 | 403 | 403 | 403 | yes | 401 | `routeFlows` |
| `/api/owner/assistant/sessions` | GET | 401 | 403 | 403 | 403 | yes | 401 | `routeFlows` |
| `/api/owner/recovery` | GET | 401 | 403 | 403 | 403 | yes | 401 | `personal`, `vault` |
| `/api/owner/recovery` | POST | 401 | 403 | 403 | 403 | yes | 401 | `personal`, `vault` |
| `/api/owner/sign-ins` | GET | 401 | 403 | 403 | 403 | yes | 401 | `consoleHealth` |
| `/api/push` | GET | 401 | yes | yes | yes | yes | 401 | `push` |
| `/api/push` | POST | 401 | yes | yes | yes | yes | 401 | `push` |
| `/api/rates` | GET | 401 | yes | yes | yes | yes | 401 | `routeFlows` |
| `/api/receipts` | GET | 401 | yes | yes | yes | yes | 401 | `dailySharePeople`, `receipts`, `receiptsAccess`, `receiptsRetry`, `routeWrites` |
| `/api/receipts` | POST | 401 | yes | yes | yes | yes | 401 | `dailySharePeople`, `receipts`, `receiptsAccess`, `receiptsRetry`, `routeWrites` |
| `/api/session` | GET | yes | yes | yes | yes | yes | yes | `routeFlows` |
| `/api/share` | POST | yes | yes | yes | yes | yes | yes | `shares` |
| `/api/shares` | GET | 401 | 403 | 403 | 403 | yes | 401 | `shares` |
| `/api/shares` | POST | 401 | 403 | 403 | 403 | yes | 401 | `consoleActions`, `shares` |
| `/api/smart-answers` | GET | 401 | yes | yes | yes | yes | 401 | `smartAnswers` |
| `/api/smart-answers` | PUT | 401 | yes | yes | yes | yes | 401 | `smartAnswers` |
| `/api/start` | GET | yes | yes | yes | yes | yes | yes | `appStarts`, `personalPhaseB` |
| `/api/start` | POST | yes | yes | yes | yes | yes | yes | `appStarts`, `personalPhaseB`, `sealRest` |
| `/api/uptime` | GET | yes | yes | yes | yes | yes | yes | `healthUptime` |
