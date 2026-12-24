# Build brief: the designs of 20 and 21 December 2026

Written 21 December 2026 for Claude Code. Build everything here in one pass, in the order given. Every product decision is already made below; do not stop to ask. Where something cannot work as written (a missing key, a Dreda function that behaves differently), take the fallback given, note it in `docs/PORTING.md` and carry on.

## How to work

1. Read `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/MOTION.md`, then this brief. The handover (`design/dredda-project-handover.md`) stays the full specification; this brief is the list of what changed and how to build it.
2. The design file is `design/Dredda v1.3.figcraft`. Each part lists its frame IDs (Mobile / Tablet / Desktop). Open them with the Figcraft connector (`screenshot` with the ID) before building each part, and match them.
3. Build in the order of the parts. After each part: `npm run typecheck`, `npm run lint`, `npm test`, then commit on the build branch with a plain message. Run `npm run build` at the end of each group (A, B, C, D).
4. Add a short section per part to `docs/PORTING.md` saying what was built, which Dreda functions were used, and any new field.
5. Keep every existing rule: new fields optional (Dredda has its own database since 21 December 2026; see `CLAUDE.md`), `src/core` changed only to fix bugs, tokens instead of raw values, Motion for movement, UK English, no em dashes anywhere.
6. Check each screen in `?preview` against its frame on all three sizes before moving on.

## Before you start

- **Commit or stash** the uncommitted "New basket item from an entry" work first (Part C3 restyles it).
- **Environment values** that new parts need. Add them to `.env.local.example` with a comment. If one is missing, the part uses its fallback:
  - `FIREBASE_SERVICE_ACCOUNT` (JSON of a service account for `dredda-2bcb5`) and `RESEND_API_KEY` plus `EMAIL_FROM` (for example `Dredda <hello@dredda.app>`). Used by Part A1. Fallback: keep today's email link.
  - No key is needed for exchange rates (Part D2 uses `https://open.er-api.com/v6/latest/{BASE}`, free and keyless). Fallback: the rates people type in Settings.
- **Firestore rules.** Part E lists every new block. Deploy once at the end with `firebase deploy --only firestore` to `dredda-2bcb5` only.
- **Server code.** There are no route handlers yet. Parts A1 and D2 add the first ones under `app/api/`. They run where `next start` runs. Use `firebase-admin` (add the dependency) only inside `app/api/` and `src/shared/server/`; never import it from client code.

---

## Group A. Global look and sign up

### A0. Global changes (do these first)

1. **Off-white background.** `--color-bg-ivory` becomes `#F7F7F5` (light) in `src/styles/tokens/colors.css`. It is the page colour behind white surfaces on New entry, the edit window, the Transactions page and first start.
2. **Transaction rows** (design: Transactions page, every list; spec in the handover under Transactions). On phone and tablet each row has:
   - left: the icon circle (pale for planned, solid red for not planned, as now), the item name, a second line (the description, or the category), and the wallet in brand red. A transfer reads "MTN Mobile Money → Everyday";
   - right: the amount with its sign (-6 500 money out, +45 000 money in, no sign on a transfer), the time (or date and time where there is no day heading), and a chip: the basket name in grey, or "Not planned" in pale red, or "Not planned*" for an emergency (Part B2), or "Unexpected" in grey for unexpected income.
   - On the Transactions page the page is off-white and each day's rows sit in one white card with 20 px corners, a soft shadow and thin lines between rows. Home and wallet history keep white with no card.
   - Desktop tables keep their columns; the wallet column is red text and amounts are signed.
   - Build it once in `entities/Money/ui` (the row) and `widgets/LedgerList` (the day card), and use it everywhere a list of entries shows.
3. **Navigation drawer** (Home section 9; frames 341469, 341951, 342494). Check `SideNav` against the design: the items spread to fill the height so the drawer never scrolls, with at least 40 px and a line before Settings and the profile; "Add entry" is a plain item under Home (icon Plus), not a button. Fix what differs.
4. **Wallet colours** (Components, frame 476608). Twelve tones: `red #E9041E`, `wine #9E0214`, `black #000000`, `gunmetal #373A3F`, `slate #6C7078`, `silver #BEC5C2`, `offwhite #F2F2EF`, `forest #1F5C45`, `ocean #1B4D7A`, `plum #4B2C5E`, `ochre #C8902E`, `clay #8C4A32`. Add them as tokens `--wallet-<name>`. Black text on silver, offwhite and ochre; white on the rest. `cardTone` (Dredda's field on `accounts`) now takes these twelve names. Read old values as: `brand` = red, `dark` = black, `gunmetal` = gunmetal, `grey` = slate, `light` = offwhite; write only the new names. The picker in New wallet, Edit wallet and Delete wallet shows all twelve: two rows of six beside the card preview, one row of twelve when it starts at the left edge (phone Edit wallet).

### A1. Email code instead of a link

Frames: Confirm email 58665 / 59416 / 60003 (now with code boxes); Wrong code 470006 / 470059 / 470112; Code expired 470165 / 470213 / 470261.

- After Create account, Dredda emails a 5-digit code. The page shows five boxes, "Send a new code in 0:45" (counts down, then becomes "Send a new code"), and "Wrong email? Change it" (today's behaviour).
- `POST /api/email-code/send`: needs the Firebase ID token in `Authorization: Bearer`. Makes a random 5-digit code, stores `{ hash, expiresAt (now + 10 min), tries: 0, sentAt }` in the top-level collection `emailCodes/{uid}` with the Admin SDK (sha256 of uid + code + a server secret is enough), and sends the email through Resend: subject "Your Dredda code", body "Your code is 48 217. It works for 10 minutes." in plain words with the logo. Refuses a new send within 45 seconds of the last.
- `POST /api/email-code/verify` `{ code }`: wrong code adds a try and returns "That code is not right. Check it and try again." After 3 wrong tries or after expiry the code is dead and the page shows Code expired with "Send a new code". On success the server sets `emailVerified: true` with `admin.auth().updateUser`, deletes the code doc, and the client runs `user.reload()` and `getIdToken(true)`. `nextStep` already reads `emailVerified`, so it moves on by itself.
- Typing the fifth digit submits. Pasting a 5-digit code fills all boxes.
- Fallback (keys missing): keep `sendEmailVerification` and the link page as it is today.
- Forgot password still uses Firebase's reset link (not changed).
- Tests: the code model (expiry, tries, cooldown) as pure functions in `entities/Session/model/emailCode.ts`.

### A2. Pick your avatar

Frames: 470309 / 470504 / 470699.

- New step after the email is confirmed and before Create PIN: route `/(auth)/pick-avatar`. Twelve avatars (the same set as Profile, `/avatars/{id}.svg`), one already chosen, Continue saves with the same `saveProfile` field Profile uses.
- `nextStep` gains one step: signed in, email confirmed, **avatar chosen**, PIN, unlocked. An account that already has an avatar skips it. Update `test` for `nextStep`.

### A3. Sign in on a device, and the PIN

Frames: Login section 5 (447932 / 447974 / 448019; 448064 / 448107 / 448153; 448199 / 448213 / 448229) and section 6, Locked after time away 448248 / 448294 / 448342.

- Decision: the PIN stays one per account, where Dreda keeps it (`users/{uid}/private/pin`). So on sign in: an account with no PIN goes through "Set a PIN for this device", "Enter it once more", "Your PIN is set", Home (the Create PIN screens with this wording when the person came from Sign in); an account with a PIN goes to Enter PIN.
- Locked after time away is built (Security); give it the design's wording: "Welcome back, Ama" and "Locked after 5 minutes away."

---

## Group B. Entries

### B1. New entry on web and tablet: everything on show, with a live preview

Frames: Forms section 0, tablet and desktop: New expense 293046 / 293136, Expense details 293356 / 293504, New transfer 293724 / 293814, Transfer details 294030 / 294174, New income 294390 / 294480, Income details 294700 / 294848, New savings 295068 / 295158, Savings details 295374 / 295518, Debt repayment 295734 / 295824, Debt repayment details 296040 / 296184. Mobile is unchanged.

- **Web (1024 and up):** form on the left, Preview on the right. The form: the five type tiles, the amount card (typed with the keyboard, no number pad, with "Add a note..."), then every detail as white tappable fields in two columns (basket, item, wallet, date, time and the type's own fields), then the Save button. Fields the app fills itself (the category from the item) have a dotted outline and cannot be tapped.
- **Tablet (640 to 1023):** the same form on top with the **number pad** beside the amount card, the preview below, Save pinned at the bottom. The custom number pad is for phone and tablet only.
- **Preview:** "How it will look": the row as it will appear in the list (Part A0), then key rows (wallet, basket, date and time, note), then **What changes**, each as "before → after": the wallet's balance; the basket item's paid amount with a bar, or the month's income or savings; Money to move; for a debt, paid back and overdue. Fine print: "Nothing is saved until you press Save expense."
- Changing a field opens a picker anchored to it (`AnchoredMenu`). In the "details" frames the wallet picker is open and the changed field has a red outline; the preview marks changed rows in pale red. The preview updates on every change.
- Build the preview as a pure function `entities/Money/model/entryPreview.ts` `previewOf(draft, data)` returning the rows and changes, using the same models Home, Budget and Debts already use. Test it with the design's figures: an expense of 12 000 from MTN Mobile Money gives 45 000 → 33 000, Electricity 0 → 12 000 (paid in full), Bills still due 76 000 → 64 000.

### B2. Planned, not planned, an emergency; expected or unexpected

Frames: Forms section 16: Expense, an emergency 474173 / 474314 / 474745; Income, unexpected 475134 / 475268 / 475692; Where the kinds show 476074 (rows, filter, Budget, Analytics).

- **Rule (James, 21 December):** an expense is Planned or Not planned. Not planned shows a switch "This was an emergency*". An emergency still counts as not planned; it only carries an asterisk so people see how much of their unplanned money went on emergencies. Income is Expected or Unexpected.
- **Where it is chosen:** on web and tablet a "Was it planned?" cell (or "Did you expect it?") takes the place of the self-filled Category cell. On the phone it sits in the details panel under the type tiles. Default: Planned / Expected.
- **What it changes in the form:** Planned and Expected ask for basket and item (as today). Not planned and Unexpected hide basket and item and ask "What was it?" (saved as the description) and Category.
- **Data:** planned or expected = linked to a basket item (`bucketItem`), as Dreda already decides. Not planned and unexpected = no basket item. New optional field on `transactions`: `emergency: true` (only on not planned expenses). Dreda ignores it.
- **Everywhere it shows:**
  - rows and details: the chip "Not planned*" and "Unplanned, an emergency" in details; a key under lists: "Planned, Not planned, * An emergency";
  - Transactions filter "Kind" with Planned, Not planned, Emergencies only (narrows Not planned), Expected income, Unexpected income. Store it in the list query like the other filters (unknown keys must not break Dreda's saved views);
  - Budget, Unplanned spending: a second line "15 000* of it was an emergency" and a split bar (red part = emergencies);
  - Analytics, "Planned against unplanned": the bar splits into planned, not planned and emergencies, and the sentence adds "Emergencies took about X a month. A rainy day basket of X would cover them." (X = average of whole months, rounded to 500).
- Tests: the kind of an entry, the emergency share in Budget and Analytics.

### B3. Edit a transaction in a side window

Frames: Transactions section 8: Edit transaction 464920 / 465008 / 465537; changed 466084 / 466175 / 466746; choose a wallet 467335 / 467445 / 467996.

- Edit from the transaction details now opens a **side window from the right** over the dimmed list on tablet and web (tablet nearly full width, the rail still showing), and a full screen on the phone with **Edit** and **Preview** tabs. Keep the route `/edit/{id}` (render it as a panel over Transactions on tablet and web).
- Form as in B1 (tablet with the number pad). Preview column: the row as it will look, **Your changes** (old → new, for example 6 500 → 8 000, Cash bag → MTN Mobile Money) and **What it does** (Cash bag gets 6 500 back, MTN Mobile Money 45 000 → 37 000, Food basket 48 000 → 49 500 of 76 000, Money to move 26 000 → 34 000). A sidebar button hides the preview.
- Changed fields get a red outline and a "Was ..." chip. **Save changes** is grey and does nothing until something changes. The bin button opens the existing delete confirm.
- Saving still uses Dreda's `updateTransactionWithAggregation` / `updateTransferWithAggregation`; entries edited elsewhere keep `editElsewhere`.
- Reuse `previewOf` from B1 with the stored entry as "before".

---

## Group C. Lists and baskets

### C1. Filter groups (and, or)

Frames: Transactions section 10, Filter group 482228 / 482542 / 482929 (and "Add a filter group" in the Filter menu, 164054).

- "Add a filter group" adds a box of filters joined by **or**. Filters outside it are joined by **and**. Each joining word is a small menu, so a group can switch to "and" and the top level to "or". Remove (×) on each filter; "Add a filter to this group"; "Clear all"; "Showing 6 of 318 transactions".
- The bar shows the whole rule as one chip: "Not planned, and MTN Mobile Money or Cash bag" (phone: "2 filters, one is a group").
- Data: keep Dreda's flat filters for Dreda; add a new optional `filterTree` to the saved list view: `{ join: 'and' | 'or', items: Array<Filter | { join: 'and' | 'or', items: Filter[] }> }`, one level of groups. When `filterTree` exists, Dredda uses it.
- Test the matcher with the design's example.

### C2. New basket item from an entry, to the design

Frames: Transactions section 9: choose a basket 476734 / 476809 / 477256; item from the entry 477754 / 477819 / 478255; Item added 478742 / 478970 / 479271; Already in a basket 479624 / 479651 / 480050; Entry deleted 480500 / 480515 / 480902; No spending basket yet 481340 / 481370 / 481772.

- Keep the logic already built (`/baskets?newItem=1&from={id}`, `assignTransactionToItem` in one step). Restyle it as a side window (tablet and web) or full screen (phone):
  - the entry card at the top;
  - "Which basket?": baskets of the same kind with a radio;
  - the item form filled from the entry, a note "Filled in from Eating out", and **What happens** (the item is added, the entry counts as planned, the unplanned total before → after);
  - on save, the Transactions list with a message "Eating out added to One-time. It now counts as planned." and **Undo** (removes the item and unlinks the entry);
  - the three dead ends as designed. "Option, New basket item" in the existing basket chooser opens it.
- Add a test for the three dead ends.

---

## Group D. First start, check-ins, feature requests, currency

### D1. First start

Frames: Login section 8: Walkthrough 1 to 4 (483371, 483711, 483991, 484499 / 483481, 483801, 484157, 484810 / 483596, 483896, 484328, 485126); Your categories 485442 / 485562 / 485687; editing 485812 / 485939 / 486071.

- Shown once per account, after the PIN on a new account: four walkthrough screens (Every wallet side by side; Record it in seconds; Plan with baskets; See what is coming), each with the real app screen in a phone, dots, Back and Next. Then **Your categories**. Then the first check-in (D2).
- Every step can be skipped: Skip on the walkthrough goes to categories, Skip on categories goes to the check-in, Not now on the check-in goes to Home.
- **Your categories:** the categories the account starts with (whatever `ensureUserDoc` creates), Spending and Income, as chips. Tap a chip to rename it in place; × archives it (Dreda's `archived`, with an Undo message); "Add a category" uses `CategoryDialog`. "Keep these" moves on.
- State: new doc `users/{uid}/settings/onboarding` `{ tourDoneAt?, tourSkippedAt?, categoriesDoneAt?, checkInSeenAt? }`. `nextStep` sends an unlocked account with no `tourDoneAt` and no `tourSkippedAt` to `/start` (only accounts created after this release: compare `users/{uid}.createdAt` with the release date constant).
- Routes: `/(auth)/start/tour/[step]`, `/(auth)/start/categories`.

### D2. Money check-in (survey)

Frames: Login section 9: Check-in, start 486206 / 486229 / 486257; a statement 486285 / 486320 / 486360; a choice 486400 / 486435 / 486475; in your words 486515 / 486534 / 486558; done 486582 / 486591 / 486605; Since you started 486619 / 486673 / 486732; Check-in due (dialog over Home) 487919 / 488090 / 488569.

- Eight questions, about 2 minutes, version `v1`:
  1. scale: "I know how much money I have across all my wallets."
  2. scale: "I plan what my money will do before the month starts."
  3. choice: "How often does money run out before the month ends?" Never, Rarely, Sometimes, Often, Every month
  4. scale: "I could handle an unexpected expense of 50 000 FCFA." (amount in the display currency)
  5. scale: "I feel in control of my money."
  6. choice: "How do you keep track of your spending today?" I do not, In my head, A notebook or phone notes, A spreadsheet, Another app
  7. scale: "Thinking about money makes me anxious."
  8. written, optional, up to 300 characters: "What would you most like to change about your money?"
  Scale answers: Strongly disagree, Disagree, Not sure, Agree, Strongly agree (stored 0 to 4).
- Schedule: at the start, after 3 months, after 6 months, then every 6 months. Data `users/{uid}/checkins/{id}` `{ kind: 'start' | 'month3' | 'month6' | 'later', version, dueAt, status: 'due' | 'done' | 'skipped', answers?: Record<string, number | string>, doneAt?, snoozedUntil?, assignedBy?: 'schedule' | 'team' }`. Create `start` at first start; when one is done or skipped, create the next one due at account creation + 3 months, + 6 months, then + 6 months each.
- Our team will pick people from an operations portal later (not built here). It will write check-in docs with `assignedBy: 'team'`; Dredda shows those like the scheduled ones.
- **Due:** after unlock, if a check-in is `due`, `dueAt` has passed and `snoozedUntil` has passed, show the dialog over Home: "Your 3-month check-in", Start, Not now (sets `snoozedUntil` to 3 days later). Skip inside the survey sets `skipped`.
- **Since you started:** after a later check-in, compare its answers to `start` for questions 1, 2, 3 and 5, with "Then" and "Now" bars and an arrow when it got better (for question 3, lower is better).
- Settings, Money check-in opens the due check-in, or the last results.

### D3. Request a feature

Frames: Settings section 10: Request a feature 489119 / 489162 / 489490; Your requests 489844 / 489883 / 490207. Settings now lists Currency, Money check-in and Request a feature (178574, 178679, 178895).

- Form: Name it; How you wish it would work; How you do it today; Where in Dredda? (optional: Transactions, Debts, Baskets, Wallets, Somewhere new); "You can email me about this request". Send request → Your requests with "Thanks. We got your request."
- Data `users/{uid}/featureRequests/{id}` `{ title, wish, today, area: string | null, mayContact: boolean, status: 'received' | 'planned' | 'built', createdAt }`. People create and read; only the team (Admin SDK) changes `status`.
- Routes `/settings/feature-request` and `/settings/feature-requests`.

### D4. Currency

Frames: Settings section 11: Currency 490560 / 490614 / 490955; Choose a currency 491322 / 491411 / 491787; Record an exchange 492189 / 492230 / 492556; Home, in naira 492908 / 493072 / 493544.

Dreda already stores every amount in its own currency (`currency` on accounts, transactions and transfers), keeps `settings.defaultCurrency` (home) and `settings.displayCurrency`, `users/{uid}/exchangeRates/{code}.rateToBase`, and converts only for display (`src/core/shared/firestore/currency.ts`). Build on that.

- **Rule (James, 21 December):** every amount shows in the display currency. Switching it converts every amount in the app, old records included, so 24 dollars never shows as 24 naira. Card and bank spending converts at the market rate **on the day it happened**. Cash converts at the rate of the **exchange that produced it**. Each wallet keeps its own currency.
- **Daily rates:** once a day, on the first app open, fetch `https://open.er-api.com/v6/latest/{defaultCurrency}`, write today's `rateToBase` (1 divided by the returned rate) into `exchangeRates/{code}` (Dreda's docs, same fields) and a new `rateHistory/{yyyy-MM-dd}` `{ rates: Record<code, rateToBase>, source: 'market' }`. If the fetch fails, keep the last rates. People can still type a rate in Settings (Dreda's behaviour).
- **Freezing the rate on an entry:** new optional fields on transactions and transfers: `rateToBase` and `rateSource: 'market' | 'exchange'` and `exchangeId`. When an entry is saved in a currency other than the home one: from a cash wallet that received money through an exchange, use that exchange's rate (the most recent exchange into that wallet on or before the entry's day); otherwise use the market rate of the entry's day.
- **Showing amounts:** `toDisplayAt(entry)`: native → home with the entry's `rateToBase` (or today's rate if it has none), then home → display with the display currency's rate in `rateHistory` for the entry's day (or today's). Balances and totals that are "now" (wallet balances, Home's total) use today's rates. Missing rate: show the native amount with its code, as Dreda does.
- **Screens:**
  - Settings, Currency: "Show amounts in" with Change (anchored picker with search, "Where you are" suggestion from the time zone, codes from `viewmodels/currencies.ts`); Home currency; the two rules as read-only rows; Your exchanges with "Record an exchange".
  - Record an exchange: You gave (amount, currency, from wallet), You got (amount, currency, into wallet), the rate and how it compares with today's market rate, the date. Saving makes a transfer from → to with new optional fields `toAmount` and `toCurrency` (the destination gets `toAmount`), plus `exchanges/{id}` `{ date, fromAccountId, fromAmount, fromCurrency, toAccountId, toAmount, toCurrency, rateToBase, transferId }`. Use Dreda's transfer write and credit the destination with `toAmount`; if Dreda's write cannot take a second amount, write the transfer for the source and a matching adjustment for the destination in the same batch, and note it in PORTING.
  - A banner on every page while the display currency is not the home one: "Showing amounts in naira (NGN). Converted at each day's rate; cash at your exchange rate." with "Back to FCFA".
- Tests: conversion at the entry's day rate, cash at the exchange rate, switching back and forth gives the same numbers, a missing rate.
- Out of scope: temporary travel wallets (a separate feature, later).

### D5. Landing page

Frames: Landing page 424880 / 426560 / 428558 (page 424877), install screens 430571 / 432266 / 434279, 436305 / 438005 / 440023, 442054 / 443734 / 445732, motion spec 447840.

- Rebuild `src/screens/Landing` to the new design. The handover's Landing section lists every section in order. No small tags above headings anywhere. The hero pill reads "Made for people who care about their spending". The quote is a placeholder: keep the layer's text but mark it in code with a comment to replace before launch.
- Motion as in frame 447840: sections fade up 24 px over 450 ms; hero lines rise 60 ms apart; the product window lifts and the floating cards drift in, then bob 6 px over 6 s; phones rise in their tiles; figures count up; reduced motion leaves a plain fade.

---

### D6. Investment payments over time (designed 24 December 2026)

Frames: Investments section 6: Akwa tontine 510577 / 510989 / 511469; Regular payments 514564 / 513503 / 514014; Mark a gap 515928 / 514683 / 515286; Record a payment, several days 517206 / 516139 / 516653; Download a report 512269 / 512622 / 513043; PDF / Statement 512000; PDF / Weekly report 512141. Rules: handover, Investments, "Payments over time".

- **What it is:** an investment paid on a schedule, money put in (a tontine, a savings scheme) or returns received, every day, weekday, week or month, a usual amount each time. It can start before Dredda. People say what happened before Dredda and where the gaps are, so every day from the first payment to today is accounted for.
- **Data**, on `users/{uid}/investments/{id}`, all optional (Dredda's own collection):
  - `putPlan: { amount, every: 'day' | 'weekday' | 'week' | 'month', first: Timestamp, walletId }` for money put in on a schedule. Returns keep using the existing `plan`.
  - `periods: Array<{ id, kind: 'before_dredda' | 'missed', from: 'yyyy-MM-dd', to: 'yyyy-MM-dd', note?: string, plan: 'put' | 'return' }>`. A `before_dredda` period counts as paid with no transaction and no wallet change. A `missed` period counts as missed. Ranges are stored, not one entry per day; the existing `missed` and `settled` arrays stay for single days.
  - A payment that covers several due days is an ordinary transaction (`linkedInvestmentId`, `investmentPart: 'put_in'` or `'return'`) dated the day it was paid, plus a new optional `investmentCovers: string[]` (the due days it pays for, `yyyy-MM-dd`).
- **One model function** `entities/Money/model/investmentDays.ts`: `daysOf(investment, transactions, today)` returns every due day from `first` to today with a state: `paid` (its own entry), `covered` (by an entry on another day, with that entry's id), `before` (in a before-Dredda period), `missed` (in a missed period, or listed in `missed`), `today`, `due` (past, not accounted for). Plus totals: due, paid, missed, still due, by month and by week. Everything on the page, the dialogs and the PDFs comes from it.
- **Regular payments dialog** (from Payments, Change; also as a block in New investment, Edit investment and Turn into an investment): I put money in / It pays me, amount, every, first payment on, paid from. "Before Dredda" names the first entry's day and holds the before-Dredda period (edit with a range calendar). "Gaps" lists missed periods with "Mark a gap". The summary beside it: due, paid, missed, due today, a timeline strip, and "Every day is accounted for" or "N days not accounted for" with a way to mark them.
- **Mark a gap:** a range calendar anchored to the link (never a sheet). Missed or Paid before Dredda, optional note, "Mark N days". Overlapping periods: the newer one wins for the overlapping days, after a confirm.
- **Record a payment** for an amount that is a multiple of the usual one (15 150 = 3 x 5 050): "Which days does it pay for?" The missed or unpaid days before it (default when there are some), the days after it (paid ahead), or only its own day (the rest counts as extra). A week preview shows before and after. Not a multiple: offer "Only this day" and say what is left over.
- **The investment page:** card Paid so far (of what was due by today; Missed N payments; Due today), Paid bar, Payments over time (By month or By week; bars: due as a dashed outline, paid before Dredda grey, paid in Dredda light red, "N missed" chips), Every day (month calendar with the five states and a key; desktop shows "December so far" beside it), Gaps and earlier payments, Payments (schedule, with Change), History (a covering payment shows "3 days"; one row for the before-Dredda period).
- **Downloads:** the Download icon button on the title row opens a menu anchored to it: Statement (any dates, default first payment to today) or Weekly report (a Monday to Sunday week). Share uses the Web Share API with the PDF file when the browser supports it, otherwise downloads. Make the PDFs in the browser with `pdf-lib` (already a dependency). The title is the investment's name; "Tracked with Dredda" with the mark sits in the footer only. Statement: period, made on, the four figures, Paid each month bars, Month by month table, Gaps, notes; every payment one by one on the following pages. Weekly report: this week's figures, a day by day table ("Paid on Thu 10 Dec" for covered days), the last 6 weeks, So far.
- **Amount by date and paid late (James, 24 December).** Store the amount as a list `amounts: [{ from: 'YYYY-MM-DD', amount }]` (one entry for most). `daysOf` uses the amount in force on each due day. Show "Change the amount from a date" under the amount in Regular payments: a date and the new amount, listed under it with Change and Remove. A covering payment marks the days it fills before its own day as "Paid late" and those after as "Paid ahead"; the key reads "Paid late or ahead". Add tests for an amount change in the middle of a month.
- **Tests:** `daysOf` with the design sample (Akwa tontine: 168 due, 146 paid, 21 missed, 1 due today, by Tue 15 Dec; monthly paid 156 550, 85 850, 151 500, 156 550, 116 150, 70 700), a covering payment backwards and forwards, overlapping periods, a weekly and a weekday schedule.

## Part E. Firestore rules to add

Add to `firestore.rules` (inside `match /users/{uid}`, owner only, as the other blocks), then deploy:

- `settings/onboarding`: read, write.
- `checkins/{id}`: read; create and update by the owner, except that `assignedBy` and `kind` cannot change after creation.
- `featureRequests/{id}`: read, create; update only if `status` is unchanged.
- `exchanges/{id}`, `rateHistory/{day}`: read, write.

Top level: `emailCodes/{uid}`: no client access at all (`allow read, write: if false;`); only the server uses it.

## Done when

- Every frame listed here matches in `?preview` on phone, tablet and web.
- `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- New tests exist for: the email code model, `nextStep` with the avatar and first start, `previewOf`, entry kinds and the emergency share, the filter tree matcher, the basket item dead ends, check-in scheduling, and currency conversion.
- `docs/PORTING.md` has a section per part; the rules are deployed to `dredda-2bcb5`.
- No em dashes anywhere in code, comments, UI text or docs.
