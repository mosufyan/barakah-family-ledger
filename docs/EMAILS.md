# Emails

Every email Barakah sends. The templates are in [`lib/email.js`](../apps/barakah-web/lib/email.js).

| # | Email | Sent when | Subject | Button |
|---|---|---|---|---|
| 1 | [Invite](#1-invite) | Someone is invited to a household | You are invited to Barakah Family Ledger | Accept invite |
| 2 | [Household setup](#2-household-setup) | Someone starts setting up the first household on a new server | Create your Barakah household | Finish setup |
| 3 | [Access request](#3-access-request) | A visitor asks for access on the public page | Barakah Family Ledger: new access request | Sign in to review (the Admin console) |
| 4 | [Password reset](#4-password-reset) | Someone uses "Forgot password?" | Reset your Barakah password | Set new password |
| 5 | [Passkey added](#5-passkey-added) | A passkey is added to an account | A passkey was added to your Barakah account | None |
| 6 | [Passkey removed](#6-passkey-removed) | Someone removes a passkey in Sign-in and security | A passkey was removed from your Barakah account | None |
| 7 | [Shared file](#7-shared-file) | Someone shares a file and asks Barakah to email the link | Amina Rahman shared a private file with you | Open the file |
| 8 | [File code](#8-file-code) | The person opening that file asks for a code | 482913 is your Barakah code | None |
| 9 | [Daily limit](#9-daily-limit) | Someone uses up a daily limit of the assistant | Barakah assistant: a daily limit was reached | Open the Admin console |
| 10 | [Wants to talk](#10-wants-to-talk) | Someone asks the assistant for a person | Barakah: someone would like to talk to you | Open Barakah |
| 11 | [Change not saved](#11-change-not-saved) | A change confirmed in the assistant could not be saved | Barakah assistant: a change could not be saved | Open the Admin console |
| 12 | [Admin access still on](#12-admin-access-still-on) | Once a month, while someone lets the Barakah admin look "Until I turn it off" | The Barakah admin can still see what you shared | None |

## What they share

- **The brand:** the logo, the strip of Barakah's six colours, and an icon for each kind of email.
- **Light or dark:** 1 to 8 follow the look chosen in the app when they are sent. 9 to 12 are always light. Some mail apps change the colours themselves.
- **The same links:** every email ends with Website, How it works, How it is protected and Questions. They are public pages that hold nothing private.
- **No button in passkey, code and admin access emails:** a fake security email works by getting a click, so these tell people to open Barakah themselves.
- **Words that show it is real:** why it was sent, that Barakah never asks for a password or a code by email, and our web address.
- **Plain words too:** each has a text version that says the same, for mail apps that show no HTML.
- **Left out on purpose:** promotions, tracking, hidden words, anything typed by a stranger that asks for access, and anything private from the ledger or a chat.

The round picture beside the sender's name is chosen by the mail app, not by the email.

## Who gets what

```mermaid
flowchart LR
  B["✉️ Barakah"]:::blue --> A["👤 The person themself<br/>1 Invite<br/>4 Password reset<br/>5 Passkey added<br/>6 Passkey removed<br/>12 Admin access still on"]:::teal
  B --> S["🤝 Someone you share with<br/>7 Shared file<br/>8 File code"]:::purple
  B --> O["🏛️ The address set on the server<br/>2 Household setup<br/>3 Access request<br/>9 Daily limit<br/>10 Wants to talk<br/>11 Change not saved"]:::amber
  classDef teal fill:#14746F,stroke:#0B4F4B,color:#fff
  classDef blue fill:#2F6FB0,stroke:#1F4E80,color:#fff
  classDef amber fill:#96610F,stroke:#6B4408,color:#fff
  classDef coral fill:#B84A33,stroke:#85321F,color:#fff
  classDef purple fill:#7656B5,stroke:#523A85,color:#fff
  classDef green fill:#267A4B,stroke:#175232,color:#fff
```

## 1. Invite

**Sent when:** someone is invited to a household. Says Contributor, Editor or Viewer, shows what that role can and cannot do, and the household's rules and limits. Template: `inviteEmailTemplate`.

## 2. Household setup

**Sent when:** someone starts setting up the first household on a new server. Goes only to the owner address set on the server. Template: `bootstrapSetupEmailTemplate`.

## 3. Access request

**Sent when:** a visitor asks for access on the public page. Never holds what the visitor typed, so nothing in it can steer an AI mail reader. Template: `accessRequestEmailTemplate`.

## 4. Password reset

**Sent when:** someone uses "Forgot password?". The link works once. Template: `passwordResetEmailTemplate`.

## 5. Passkey added

**Sent when:** a passkey is added to an account. Says which passkey and when. It tells people to open Barakah themselves, because a fake security email works by getting a click. Template: `passkeyEmailTemplate`.

## 6. Passkey removed

**Sent when:** someone removes a passkey in Sign-in and security. A password reset, or an owner removing all of someone's passkeys, is listed in Activity and sends no email. Template: `passkeyEmailTemplate`.

## 7. Shared file

**Sent when:** someone shares a file and asks Barakah to email the link. Names the sender, never the file. Mentions a password only when there is one. Each person can open the file only as many times as the sender chose. Template: `shareEmailTemplate`.

## 8. File code

**Sent when:** the person opening that file asks for a code. The code works once, for 10 minutes. Template: `shareCodeEmailTemplate`.

## 9. Daily limit

**Sent when:** someone uses up a daily limit of the assistant. It comes once for each limit, not for every question after it. Goes to whoever runs Barakah, as do the next two. Template: `assistantLimitEmailTemplate`.

## 10. Wants to talk

**Sent when:** someone asks the assistant for a person. Never holds what they wrote. Template: `chatRequestEmailTemplate`.

## 11. Change not saved

**Sent when:** a change confirmed in the assistant could not be saved (not at present: the assistant's changes are switched off). Never holds the change or its reason, which can name someone's entries. Template: `changeNotSavedEmailTemplate`.

## 12. Admin access still on

**Sent when:** someone chose "Until I turn it off" when they let the Barakah admin look at Family and Zakat, or at their own Daily. It goes once a month to the person who gave it, until it is stopped. It says what can be seen, that nothing can be changed, and since when. It holds no amounts. Access to edit always ends by itself, so it needs no reminder. Without email set up, no reminder is sent. Template: `adminAccessEmailTemplate`.

## Changing an email

1. Change its template in `lib/email.js`. Every email is written there: a test fails if one is written anywhere else. Words passed as `title`, `subtitle` and `why` are made safe for you; anything put in `bodyHtml` must go through `escHtml`.
2. A new icon is a line in `lib/emailIcons.js`, then `node scripts/make-email-icons.mjs`. The server lets mail apps load only the pictures listed there.
3. Run `npx vitest run tests/email`.
4. To see them all, run `node scripts/capture-emails.mjs`. It draws each one with made-up people in `docs/assets/emails`, which git ignores, and sends nothing.

Run these from `apps/barakah-web`. After publishing, look at a real one in Gmail and Apple Mail.
