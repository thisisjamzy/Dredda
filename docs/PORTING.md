# What came from Dreda

Ported on 19 December 2026 from `Documents/Projects/Dreda/Kraig`.

## Method

1. Took Dreda's money tests (list below) and followed their imports through Dreda's app to find every file they need: 95 files. 91 were copied as they are; 4 were cut or replaced by 2 smaller files (below). `src/core/` holds 93 files.
2. Copied them into `src/core/`, keeping Dreda's folder tree, and changed `@/src/` to `@/src/core/` in imports.
3. Copied the tests into `test/`, pointing at `src/core/`.
4. Replaced every em dash in comments and test names (UK writing rule). Tests that check text has no long dashes now use `\u2014` escapes.

## Tests ported (43 files, 399 tests, all passing)

balanceAudit, basketMonthNote, basketPage, budgetFlow, debtInterest, debtRepayments, debtSchedule, debtStatement, debtWalletEffect, dismissals, exchangeDateTime, financeInsights, funding, homeDebt, incomeLineItems, incomeLines, incomeLinks, itemLife, keyCharts, listQuery, loanFunding, monthBudget, moneyPlanningMigration, moveFees, movePayment, notifications, occurrences, pickerGroups, pickerSource, planEngine, plannedTransfers, plans, recurrence, refClaims, refs, revertReconciliation, spendSplit, templates, transactionTime, walletFees, walletWindow, wallets, writeGuard.

Three test fixtures gained `borrowed: false` (a field Dreda's `FinTx` requires; Dreda's type check never covered its tests) and one import lost its `.ts` ending.

## Cut while porting

| In Dreda | In Dredda | Why |
|---|---|---|
| `shared/import/taskList.ts` | `src/core/shared/import/cells.ts`, its generic cell, date and time parsing only | The rest is the task import |
| `viewmodels/projects.ts` | `src/core/viewmodels/labelHues.ts`, the label hues only | Projects are time management |
| `widgets/Debts/DebtRing.tsx` | Its `DebtRingState` type moved to `src/core/viewmodels/debt.ts` | The core never imports a widget |
| `config/env.ts` calendar bridge URL | Removed | Calendars are out of scope |

## Tests removed, to bring back with the screens

These read Dreda's own screen files to check behaviour. Dredda's screens are new, so each one returns as a test against Dredda's screen when that screen is built:

- Reconciling and clearing writes balance adjustments, and the reconciliation screen offers the clear (balanceAudit).
- A wallet page lists every transaction and transfer on it, with the history filters (balanceAudit).
- The debt statement PDF builds with the receipt fonts and logo (debtStatement). Needs Dredda's fonts and logo.
- The category page always shows the split, filters by part and labels each row (spendSplit).
- From walletWindow: reconciling for a window compares the ledger on its last day; a wallet has its own audit page; history lists can select and delete transactions; a transfer opens as a transfer from any link; rows swipe to edit and delete; a fully paid basket item can still take a payment, only a closed basket takes its items away; an item page shows Health above its summary.

## Not ported yet

- The rest of Dreda's money tests that test its page view models (basketPages, budgetPages, debtsPage and others), and moneyImport and importRunner (they still lean on task code). Port each with the screen that needs it.
- Firestore rules, indexes and Cloud Functions (the PIN): with sign-in.

## Sign in and the PIN (19 December 2026)

- Its own Firebase project, `dredda-2bcb5` (`.env.local`, `.firebaserc`), since 20 December 2026. Until then Dredda shared Dreda's project. It moved because Dreda's users must keep their data untouched while Dredda is built. The data layout under `users/{uid}` is still Dreda's, so data can be copied across later. A Dreda account does not sign in to Dredda: people sign up again.
- `firestore.rules` and `firestore.indexes.json` are Dreda's (`Dreda/Kraig`, last changed 11 December 2026), copied unchanged and deployed to `dredda-2bcb5` on 20 December 2026 with `firebase deploy --only firestore`. Dreda's Cloud Functions are not deployed: Dredda calls none. When Dreda's rules change, copy them across and deploy again. Never deploy from this repo to Dreda's project.
- `ensureUserDoc` is ported unchanged (`src/entities/Session/api/ensureUserDoc.ts`), including the Unjustified wallet.
- The PIN lives where Dreda kept it, `users/{uid}/private/pin` as `{ pinHash, updatedAt }` with bcrypt. Dreda's `setPin` and `verifyPin` Cloud Functions are not deployed (Spark plan) and its rules let the owner read and write that document, so Dredda hashes and checks in the browser (`src/entities/Session/api/pin.ts`), and caches the hash on the device for offline use.
- Order of steps (`nextStep`, tested): signed in, then email confirmed, then a PIN, then unlocked. Five wrong PINs ask for the password again.
- A password sign-in unlocks the session. The PIN is asked again on each new browser session or app launch (`sessionStorage`).
- `users/{uid}` is written only after the email is confirmed, so "Wrong email? Change it" can delete the just-made account without leaving data behind.
- `proxy.ts` redirects from a plain `dredda-signed-in` cookie, as Dreda did. It is not a security check; Firestore's rules are.
- `/reset-password` handles Firebase's email links (`mode=resetPassword` and `mode=verifyEmail`). Firebase only sends people there once the email templates' action URL points to it. That setting is project-wide, so changing it changes Dreda's emails too.

## Home (19 December 2026)

- Ported unchanged for Home's live data: `shared/firestore/hooks.ts`, `queries.ts`, `incomeLines.ts`, `shared/hooks/useMonthBudget.ts`, `useBucketLineItemsByBucket.ts`, `useFirebaseUser.ts`, `shared/time/recordedAt.ts`, `viewmodels/currencies.ts`. The lint rule `react-hooks/set-state-in-effect` is off for `src/core` only, because these hooks reset state on purpose when their query changes.
- Home's own figures (`src/entities/Money/model/home.ts`, tested with the design's sample month) are new to Dredda: balance, bills left, money to move, calendar dots and spending by basket. They read Dreda's month budget and do not write anything.
- Development only: `?preview` shows any page with the design's sample data, without signing in, and nothing is saved. Opened on a page of the app it stays on from link to link (a `dredda-preview` cookie, `src/shared/lib/preview.ts`) until `?preview=off`, sign out or the sign in pages. It is off in production builds.
- "Unaccounted for" is the balance of Dreda's `unjustified` wallet: what balance checks found missing and no entry has explained yet. Dreda's own Home showed only this month's part. The row is hidden when nothing is missing.
- The phone menu and tablet drawer show a figure beside each page, read only while the menu is open.

## Transactions (19 December 2026)

- Ported unchanged for the list and its writes: `shared/firestore/aggregation.ts` (deletes that put money back and correct the monthly figures, and assigning an entry to a basket item) with `debtWrites.ts`, `debtSchedule.ts`, `storedDates.ts`, `shared/refs/registry.ts` and `shared/import/serverTimeMarker.ts`; `shared/listQuery/useListQuery.ts` and `shared/hooks/useBucketItemOptions.ts`.
- The list uses Dreda's list id `transactions-all`, so sorts and filters saved in Dreda (`users/{uid}/settings/listViews`) open the same in Dredda. The page for one basket item saves under `transactions-all-item`.
- The ported writes drop fields by naming them with a leading underscore, so in `src/core` lint accepts unused names starting with `_`.
- Delete is Dreda's hard delete: it cannot be undone. The design's "You can undo this for 30 days" is not used.
- Rows are named as Dreda names them: the basket item, else the category, else the description.
- New to Dredda and tested (`test/moneyLedger.test.ts`): the list rows, day totals, figures, one item's history and what a delete changes (`src/entities/Money/model/ledger.ts`).
- The Basket filter has a "Not in a basket" choice (value `none`, as in Analytics): expenses with no basket. Income and transfers never match it. It can be ticked with named baskets.
- Not built yet: filter groups (and/or).
- New basket item from an entry (Add to a basket, `/baskets?newItem=1&from={id}`): Which basket? (baskets of the same flow), then the basket item form filled from the entry (name, amount, category, wallet, its day). Add item and the entry saves the item and puts the entry in it with Dreda's `assignTransactionToItem`, in one step (`BasketItemDialog`'s `afterSave`). No design frame; it reuses the item form.

## Wallets (20 December 2026)

- `src/core/shared/firestore/walletWrites.ts` is Dreda's, ported unchanged: `walletEditPatch` refuses any change to the balance or currency, so a wallet's amount only moves through entries.
- Blocking a wallet sets Dreda's `notSpendable`. Unblocking clears `notSpendable` and `frozen`. Dreda's `frozen` would also stop moves out, and `lockedAmount` does not cover money that comes in later, so neither is used to block. Blocked wallets and Savings Accounts count as savings everywhere (Home, Wallets, the block question).
- Two new optional fields on `accounts`: `use` (what the wallet is for) and `cardTone` (`brand`, `dark`, `gunmetal`, `grey` or `light`). Dreda ignores both. Dreda's `color` is left as it is.
- Deleting a wallet is Dreda's archive (`archived: true`, the rules refuse hard deletes). Its money moves to another wallet by a transfer, or is recorded as an expense "Closing <name>". This month's payments move to the chosen wallet (each basket item's `accountId`). Undo, on the toast, reverses all three.
- "Move money here" and "Move money" open `/new?type=transfer&from=&to=&amount=`. The move itself comes with New entry.
- "Check again" and "Check it" open `/settings/balance-check`, which is not built yet. In Dreda a balance check sets the wallet to what was counted; Dredda only reads the latest check here.
- Left for later: spending or moving from a blocked wallet (design frames 99493 and 99998, with New entry), what a wallet is made of and Reinvest returns (with Investments).

## New entry (20 December 2026)

- One page for every entry (design: Forms, section 0). It saves the way Dreda's `logic/addTransaction/useLogic.ts` `handleConfirm` does, using the core write functions already ported:
  - a basket item: `recordBucketLineItemPayment`, fully paid only when the amount clears what is still due this month (income never closes);
  - not planned: `createTransactionWithAggregation` with the chosen category (Dreda's `recordHistoricEntry` without unaccounted money);
  - a transfer: `createTransferWithAggregation`, kind "Wallet to wallet", with its charge;
  - savings: a transfer "Wallet to savings" into a savings wallet, with the savings basket's `goalId` and `forMonth` when one is chosen (Dreda's "moved" savings; its "frozen in place" mode is not offered);
  - a debt repayment: `recordRepayment`, from a wallet, refusing more than the wallet holds.
- Every entry is written with `withTransactionTime` (the chosen day, and the time typed or the time it is saved), in the user's settings time zone.
- A link fills the form: `/new?type=transfer&from=&to=&amount=` (Wallets' "Move money") and `/new?wallet=` (a wallet's add button).
- Left for later: templates (the header's copy button and "Save as a template"), paid from income, money a balance check found unaccounted, borrowing more or being paid back on a debt, investment returns, and recording from a planned debt or income line. Also left for later: the warning for spending or moving from a blocked wallet (Wallets frames 99493 and 99998). For now a blocked wallet can still be chosen to pay an expense, a transfer or a repayment; only savings leaves blocked wallets out of "From wallet". Every type that takes money out checks the wallet holds enough.

## Baskets (20 December 2026)

- **Data.** Baskets are Dreda's `buckets` and their `lineItems`, read as they are. What a basket has paid comes from transactions and transfers whose `bucketItem` points at one of its items, filled into each occurrence in date order. Each occurrence comes from Dreda's `itemOccurrenceDetail` and `basketCadenceOf`. Dreda's managed debt-repayment basket is hidden: Debts will show it.
- **Writes.** New basket, Edit basket, the item form and Delete basket use Dreda's `createBucket`, `createBucketLineItem`, `updateBucket`, `updateBucketLineItem`, `deleteBucketLineItem` and `archiveBucket`/`restoreBucket`, unchanged.
  - Delete archives the basket, so Undo and Settings can bring it back.
  - An item with payments cannot be deleted; Dreda's own message says so.
- **Kept on edit.** Dreda's updates overwrite whole documents, so the forms carry over what they do not show:
  - for an item: priority, necessity, how it repeats, the savings wallet, charges and sub-items;
  - for a basket: description, currency and defaults.
  - How often (cadence) is written only when it changes. An older basket with no stored cadence keeps its items' own schedules; writing one would make its one-off items repeat.
  - A start month is written only when one is chosen.
- **Share or print** reuses the Transactions sheet, PDF and print code, with a basket sheet for one month (or the whole of a one-time basket).
- **Left for later:**
  - "Or start from what you already do" suggestions, and "People also add" chips, in New basket.
  - Making each month's one-time basket by itself.
  - Paying an item due in a month after this one (no Pay button there).
  - Savings baskets are saved as Dreda buckets of type Savings. New entry's savings choice still lists `savingsGoals`, so linking a saving to a savings basket waits for Savings goals.
  - "Filter items" is not in the three-dot menu: the filter sits by Items instead.

## Budget (20 December 2026)

- **Data.** A month is Dreda's `useMonthBudget` and `monthTotals`, unchanged. `src/entities/Money/model/budget.ts` turns the result into the page's card, figures, chart, money to move, coming up, baskets and lessons (tested in `test/moneyBudget.test.ts` with the design's sample month). What people change goes through `src/entities/Money/api/budgetWrites.ts`, on Dreda's own writes (`src/core/shared/firestore/{overspend,moves,bucketBudget}.ts` and `budget/planPatch.ts`, ported with only the imports changed).
- **Days of quiet items.** Dreda gives no due day to income that comes bit by bit, or to savings set aside. `quietDates` reads their days from the same rule (`itemOccurrenceDetail`), so weekly shop sales show in Coming up and a saving says the day it is planned for. `src/core` is not changed.
- **A past month's chart** shows what was spent and saved, not what was planned, so it agrees with Left over.
- **Money to move** gives the day the wallet first runs short.
- **One income** (`/budget/income/[line]?month=`, build kit M2.2, 22 December 2026) opens from its row on the income plan and from an income's item page. It shows what the income is planned to pay for, every payment made from it, and planned, spent and left. The figures are Dreda's `incomeLedger`, fed by `ledgerInputs` (ported now). Dredda adds `payments` to each ledger line, so the list always adds up to what was spent. A payment with no `fundingLineId` field follows its item's link; one with `null` ("Not from an income") counts against none. Still to come from M2: "Paid from" on New entry and Edit, a loan's own tab, and money carried over.
- **Unplanned spending** (`/budget/unplanned?month=`) lists expenses in no basket item. Something bought three times or more this month, whose category a monthly basket already holds, is offered for that basket. The button opens New basket item filled in, so nothing is saved until the person confirms. "Not now" lasts until the page is opened again.
- **Moves between baskets** are Dreda's `allocations`, and every one can be undone.
  - "Plan it" moves money from Not planned yet into a basket item: this month's, or next month's for a one-time basket such as a trip.
  - Covering an overspend has the reason `cover_overspend`. Moving what is left has `reallocate_leftover`.
  - "Keep it free" records nothing.
- **Money from an earlier month or a wallet** ("Take X from Everyday") lowers what the month needs from its own income. `withMoves` in `model/budgetMoves.ts` works this out on top of Dreda's totals. It is a promise, not a transfer.
- **Why it happened** is an `overspendJustifications` record with the reason `other`. "Not sure" is stored as `partly`.
- **Closing a basket for a month** keeps one note, as in Dreda: how it went, then what was typed.
- **Paid another way** is a `moveResolutions` record. Dreda has no separate value for "Someone else paid", so it is stored as `not_needed`, the same as "No longer needed".
- **Recording a move** to savings keeps the basket item on the transfer, so it counts as saved. The charge is always typed.
- **A one-time expense** goes into the Expense basket named "One-time", made the first time it is needed.
- **Budget sheet.** Share, print and PDF use the same sheet as Transactions, with a `budget` kind.
- Tested in `test/moneyBudgetPlan.test.ts` (the sums, not the writes).
- **Left for later:** "Remind me" in an item's menu, until Dredda can send reminders.

## Debts (design page Debts)

Routes `/debts` and `/debts/[id]`. The sums are Dreda's (`viewmodels/debtInterest.ts`, `viewmodels/debtSchedule.ts`); `src/entities/Money/model/debts.ts` turns them into the page's words, and `api/debtWrites.ts` calls Dreda's writes. Tested in `test/moneyDebts.test.ts` and `test/debtWalletEffect.test.ts`.

Also ported: `firestore/funding.ts` and `firestore/plannedDebt.ts` (loans you expect).

Changed in the core, with the fields and the layout kept as they were:

- **Money lent** (`direction: 'owed'`) is money out when it is lent and other income when it comes back. Dreda wrote it as a loan received.
- **Dated repayments stay** when the regular plan is changed, skipped or removed. Dreda dropped them.
- **Moving the next payment** takes the place of the plan's own next date. Before, the old date came back after the moved one.
- **Deleting a debt with repayments** is allowed: its entries stay as ordinary transactions. Dreda refused. A debt with no repayments still takes its borrowing entry with it, as in Dreda, and the dialog says so.

Decisions:

- "Repay by" is a dated repayment of everything left, so it is the same data Dreda already reads.
- A plan is a fixed amount each time. "20 000 a month, plus interest" has no field to live in, so the sample loan uses dated repayments.
- Closing or deleting a debt, or paying the last of it, removes its dated repayments that are not paid yet, with their budget lines. Undo after closing or paying puts them back.

Left for later: reminders ("Remind me").

**What an expected loan pays for** (design frame 251578): the form lists the baskets with something still to pay or save in the loan's month, each with a tick. Dreda links items, not baskets, so a ticked basket links its open expense and savings items for that month with Dreda's own `createPlannedDebt` purpose `link`, then `linkPlannedItems` and `unlinkPlannedItem` when it is changed from the loan ("What it pays for"). Each card says how much of it the loan covers, sharing the loan out in the order listed (`model/loanPurpose.ts`). Removing the loan unlinks them. A loan Dreda planned with an older income line is not shown as linked.

## Payments calendar (design page Payments calendar)

Routes `/payments` (with `?month=yyyy-MM`) and `/payments/ready`. `src/entities/Money/model/payments.ts` puts Dreda's month budget and debt schedule together, and `api/paymentWrites.ts` calls Dreda's writes. Tested in `test/moneyPayments.test.ts` (the sums, not the writes).

Also ported: `firestore/movePayment.ts`. It now gives back the id of the copy it makes, so Undo can take it away.

- **What is listed.** Basket items with a due day, and repayments of what you owe. The budget lines Dreda keeps for scheduled repayments (basket `debt-repayments`) are left out, because the debts themselves give them. Money owed to you is not listed.
- **Still to pay** leaves out what is overdue, which has its own row, as in the design (81 000 and 5 000).
- **Paid** is every basket expense paid in the month and the repayments made in it. The design says 172 000; the sample also has the school fees loan repaid on 15 December, so the page says 193 200.
- **A repeating payment missed in a month that is over** is "Not paid", not overdue, as in Dreda. A missed debt repayment stays overdue and shows in this month.
- **Ready to pay** goes through payments by date and takes each from its own wallet while the wallet can cover it. Money to move or save is left out: it is recorded on Money to move.
- **Paying several** saves one entry at a time. If one fails it stops there, says so, and Undo takes back only those recorded.
- **Close for this month** is Dreda's `closedFor` on the item. **Postpone** uses `movePlan`: within the month it is that month's own date; into another month, this month is skipped and a one-off copy is made in the other. An item due several times a month cannot be postponed.
- **The plus button** adds a one-time expense to the One-time basket, stored with `itemKind: 'payment'` so it shows on its day.

Left for later: expected returns from investments (not designed yet).

## Analytics (20 December 2026)

- `/analytics` answers nine questions about a week, month, quarter or year, each with a figure, what changed, a chart and a sentence. `src/entities/Money/model/analytics.ts` works them out and `test/moneyAnalytics.test.ts` checks them against the design's December.
- `api/useAnalytics.ts` follows Dreda's `useFinanceData`: entries and transfers since the start of last year, with each month's expected income from `buildMonthBudget` and the income lines, so it matches Budget. Borrowed money is never income.
- A period that is not over is compared with the same days of the one before ("by this date"). Balance checks are the exception: they are few, so the whole period before is compared. A week is the last seven days.
- "Not planned" means paid for no basket item, as on Unplanned spending.
- A wallet filter applies to every question. A basket, category or plan filter can only describe spending, so the other questions are left out and the page says so.
- Amounts inside sentences are marked in the model, so Hide amounts covers them too. Every chart has its figures in a table for screen readers.
- The phone menu's "left" beside Budget is what planned spending still has to pay, the same figure as the first card here.

## Forecast (20 December 2026)

- `/forecast` shows what is left at the end of this month and the next six. `src/entities/Money/model/forecast.ts` turns month budgets into what Dreda's engine (`core/viewmodels/plans/engine.ts`) reads; `test/moneyForecast.test.ts` checks it against the design.
- `api/useFinance.ts` is the shared reading of several months (it was inside `useAnalytics`). It now also counts a payment made early or late in the month it was for, as `useMonthBudget` does.
- What counts: planned income, baskets, savings, debt repayments and the usual unplanned spending (Dreda's weighted average of up to six whole months). Money still to be borrowed does not count, and neither do moves between your own wallets.
- One-off means once, quarterly or yearly. The items of a one-off basket move together on the board, and one by one on the calendar.
- Trying a move saves nothing. "Keep it" uses `postponePayment` for each payment; if one fails, those before it go back.
- The cushion is Dreda's `settings/planDraft.cushion`. With none set it is a month of must-have spending, as in Dreda.
- Figures are month ends. When a month ends above zero but has days below it, the answer says so.

## Investments (20 December 2026)

- Dreda has no investments, so this is new. Each one is a record in `users/{uid}/investments/{id}`, Dredda's own collection beside Dreda's; nothing of Dreda's layout changes. `firestore.rules` has its block, which must be deployed to `dredda-2bcb5` before saving works.
- The record holds only what the investment is and what it should pay: name, who runs it, dates, the expected returns (`plan`) and the days marked as missed. Every amount is an ordinary transaction with three new optional fields: `linkedInvestmentId`, `investmentPart` (`put_in`, `reinvested`, `return` or `closing`) and `investmentDue`, the expected day a return answers. Dreda ignores these fields. Totals are worked out from the transactions, so deleting a return in Transactions corrects the investment.
- Money put in is an expense in the "Investments" category; returns and what comes back on closing are income in "Investment returns". Both categories are made the first time they are needed. Entries go through Dreda's `writeTransactionContribution` and `createTransactionWithAggregation`, so wallets and monthly figures stay right. An investment "already running" when it is added moves no money.
- Deleting an investment removes only the record and its plan; its entries stay.
- `src/entities/Money/model/investments.ts` works out what is still to recover, the expected returns, on-time counts, payback and the form notes; `model/walletParts.ts` works out what a wallet's money is made of (free money spent first, then returns, oldest first; savings stay). `test/moneyInvestments.test.ts` checks both against the design.
- New entry: an income can be a return from an investment (link `/new?type=income&investment=id`). It takes the investment's category and answers its oldest expected return unless "An extra one" is chosen.
- The forms and record pages of Debts and Investments share `entities/Money/ui/MoneyFields.tsx` and `widgets/MoneyRecord`.

Not built yet: reminders (until Dredda sends them), and investments on Payments calendar, Home, Analytics and Forecast. Money put in counts as money out, as money lent does.

## Settings: reconcile, balance checks, archived baskets, import (20 December 2026)

- Reconcile and revert use Dreda's `unaccountedBalance.ts` (`performReconciliation`, `previewRevertReconciliation`, `revertReconciliation`), copied into `src/core/shared/firestore/` with one change: the transfer kind type comes from `FirestoreTransfer['kind']`, as Dredda has no `viewmodels/categories`.
- Archived baskets use Dreda's `restoreBucket` and `deleteBucket` unchanged: a basket with linked payments or budget moves cannot be deleted, so the dialog says so (the design shows deleting it anyway).
- Import data is Dredda's own (Dreda's importer reads a whole workbook of every record type). Dates and times are read with Dreda's `core/shared/import/cells.ts`. Each row goes through Dreda's `createTransactionWithAggregationWrite`, marked `isHistoricBackfill` with one `backfillBatchId` per import, so Undo is Dreda's `deleteBackfillBatch`.
- New field, Dredda's own: `importId` on transactions (the row's ID in the imported file), so the same row is never added twice. Optional; Dreda ignores it.
- Export data is Dredda's own (Dreda exports a workbook with its own library; Dredda has none, so CSV, the zip and the Excel file are written in `model/exportData.ts`). Transactions go through the same ledger as the Transactions page. Each month's budget comes from `monthBudgetFrom`, the body of `useMonthBudget` moved into a plain function so both use it; the hook's behaviour is unchanged. The PDF merges the sheets Share already makes. Import data now also recognises a record's own ID, so an exported file imports again without repeats.

## Notifications

- `src/core/shared/firestore/notificationWrites.ts` is Dreda's file with only the import paths changed. Notifications stay in `users/{uid}/notifications` and the settings in `users/{uid}/settings/notifications`, with Dreda's fields.
- Dreda's `reconcileNotifications` still decides each change. Dredda wraps it in `notificationWrites` (`src/entities/Money/model/notifications.ts`), which keeps at most five notifications per person (decided 20 December 2026, to avoid needless writes): the most urgent first, and one that no longer applies or drops out of the five is deleted at once instead of kept 30 days as resolved. Nothing is written when nothing changed.
- Dreda's time, task and calendar rules are left out. Dredda's own rules cover payments due or overdue, debt repayments, a wallet running short, the forecast dropping below the cushion, and no entries for four days.
- The rules run in the browser while the app is open (`useNotificationsRunner` in the app shell), as in Dreda. There is no Cloud Function and no push yet.

## Categories

- Categories stay in `users/{uid}/categories` with Dreda's fields. What a category covers is saved in Dreda's `notes`.
- `src/entities/Money/api/categoryWrites.ts` `createCategory` is Dreda's `createCategoryWrite` (with its short ID and write guard), keeping the notes as typed. Archiving sets Dreda's `archived`; nothing is deleted, so entries keep their category.
- A category can be added or explained at any time: from Settings, and from every place one is picked (New entry, basket items, new baskets, one-time expenses), through the shared `CategoryField` and `CategoryDialog`. Two categories of the same type cannot share a name.

## Security (Settings)

- Change PIN asks for the current PIN, then the new one twice, and saves it where Dreda keeps it (`users/{uid}/private/pin`, a bcrypt hash). A wrong current PIN counts towards the 5 tries.
- Locked after time away is new in Dredda (Dreda had no auto lock). The time (1, 5, 15, 30 or 60 minutes, 5 by default) is kept on each device in localStorage, like the PIN tries, so nothing is added to Firestore. `useLockAfterAway` in SessionGate notes when the app goes to the background and, on return after that time, ends the unlock and opens Enter PIN, which goes back to the same page.
- Change password sends Firebase's reset link, as Profile does.

## Investment returns on the Payments calendar

- `returnsOf` (model/payments.ts) lists, for a month, the returns each open investment expects (from `investmentView(...).due`, so missed and answered days are respected) and the returns received in it. A late one is carried into the current month, like a missed debt repayment.
- Returns are money coming in, so they never count in Still to pay, Ready to pay or the payment sections. They have their own list, "Coming in from investments", share the calendar's dots (late is black), and show on a chosen day. Record opens New entry with `?type=income&investment=`, which answers the oldest open return; the money put in coming back opens the investment.
- Hidden while the payments are filtered, as the filters are for payments.

## Investment returns on Home and Analytics

- Home: the phone shows the next return still to come in under the next bill; tablet and desktop list the next 3 under Upcoming payments, apart from Total due. Both read `returnsOf` for this month.
- Analytics: "What did my investments bring in?" shows only when there are investments. The figure is returns received in the period, compared like the other cards. The bars set received against expected, where expected is what came in plus what is still owed for that stretch (returns marked as missed are left out). The sentence says how much of what was put in has come back, and how many returns are late. The wallet filter applies to the return's wallet.
- Forecast: `returnRows` adds the returns still to come in each month as money in (lane `income`, group "Investment"). A late one is carried into this month and counts from today, like late expected income. They have no basket item, so "10% less" lowers them like other income but the "No ..." choice never names an investment.

## Late income and import notifications

- `income_late` ("Shop sales came in?"): one for each expected income that Dreda's `incomePrompts` (core budget/automation.ts) calls late: a set day that has passed with nothing received. Record it opens New entry with the income item filled in. Dreda's "Not yet" answer (`incomeSnoozed` on the month doc) is not ported; the menu's Snooze does the same for the notification.
- `import_finished`: written once when an import ends (`notifyImportFinished`, which reads the mute setting once), and removed again by Undo. It is a message with `expiresAt` 3 days on, so `notificationWrites` keeps a stored message that is still in date among the five, and deletes it once it expires. Its severity is Dreda's `positive`, so when five more urgent ones exist it is the first to go.
- Both can be turned off in Settings, Notifications.

## Edit entry

- Edit on an entry opens the New entry form at `/edit/{id}` (`?kind=transfer` for a transfer), titled Edit entry, filled from the saved doc (`readEntry`, `draftOfStored`). There is no design frame for it, so it is the New entry form with Save changes.
- Saving uses Dreda's own edits: `updateTransactionWithAggregation` (takes back the old wallet, month, category and basket link, applies the new) and `updateTransferWithAggregation`. The time follows Dreda's `editedTransactionTime`: changing only the day keeps the stored clock time.
- A transaction can switch between expense and income, a transfer between transfer and savings. Borrowed money, investments and Debt are not offered.
- Entries tied to a debt, an investment or a balance check are not edited here: the page says where they are changed and links there (`editElsewhere`).

## A0. Global look (build brief, 21 December 2026)

- **Off-white.** `--color-bg-ivory` is now `#F7F7F5`. The Transactions page sits on it, with each day's rows in a white card (`--radius-2xl`, 20 px, and `--shadow-1`). Home and a wallet's history stay white with no card.
- **One row everywhere.** `entities/Money/ui/EntryRow` draws every entry; `model/entryRow.ts` decides what it says: the second line (description, else category), the wallet in red ("MTN Mobile Money → Everyday" for a transfer), a signed amount (none on a transfer), and the chip (the basket, "Not planned", or "Unexpected" for income with no basket item). On computers the same parts become table columns. Rows carry a new `inBasket` and `toWallet`; nothing new is stored. Dates on rows drop the year when it is this year.
- The design shows day headings under "Date, newest first". The list keeps the earlier rule (day headings only for a date sort the person chose), so the default list is one card.
- **Navigation drawer.** A page row is never less than 40 px (`--nav-row-least`). On a very short window the list scrolls rather than squash the rows.
- **Wallet colours.** Twelve tones as `--wallet-<name>` tokens. `cardTone` now takes `red, wine, black, gunmetal, slate, silver, offwhite, forest, ocean, plum, ochre, clay`; the five older values are read as red, black, gunmetal, slate and off-white (`toneOf`), and only the new names are written. Black text on silver, off-white and ochre. The picker shows two rows of six beside the card, and one row of twelve where it has the width. Home's wallet cards now use the chosen colour too.

## A1. Email code instead of a link

- After Create account, Dredda asks `POST /api/email-code/send` (with the Firebase ID token) for a 5-digit code. The server stores `{ hash, expiresAt, tries, sentAt }` in the top-level `emailCodes/{uid}` with the Admin SDK (sha256 of uid, code and a server secret) and emails it through Resend. A new code waits 45 seconds. `POST /api/email-code/verify` takes `{ code }`: a wrong code costs a try, the third wrong try or ten minutes kills it, and the right one sets `emailVerified` with `updateUser` and deletes the doc. The page then reloads the user and its token and moves on.
- The rules for the code (life, tries, wait) are pure, in `entities/Session/model/emailCode.ts`; the routes are in `app/api/email-code/`; `firebase-admin` is used only there and in `src/shared/server/`, and only with a service account whose `project_id` is `dredda-2bcb5`.
- The page is five boxes over one real input (`shared/ui/CodeBoxes`), so typing, pasting a whole code and the phone's code suggestion all work; the fifth digit sends it.
- **Fallback, in use now.** `GET /api/email-code/status` says whether this server can send codes. Without `FIREBASE_SERVICE_ACCOUNT`, `RESEND_API_KEY` and `EMAIL_FROM` (see `.env.local.example`) it says no, sign up sends Firebase's link as before, and the page is today's link page. The link is sent once per ask, never retried by itself, because Firebase limits how often it sends. The email leads back to `/confirm-email` only when the site's domain is in Firebase's authorised domains (Authentication, Settings), which `entities/Session/api/returnLink.ts` checks first; without that the link still confirms and the open page moves on. When an email does not go, the account still exists, so sign up and sign in carry on to `/confirm-email`, which says so and offers to send it again. `?preview` always shows the code page (48217 is the right code there).

## A2. Pick your avatar

- A step after the email is confirmed and before Create PIN: `/pick-avatar`. Twelve avatars (`public/avatars/illustrated-1.svg` to `-12`, exported from the design's Avatar art), the third already chosen; Continue saves `avatar` in `users/{uid}/settings/profile`, the field Profile saves (`saveAvatar`).
- `nextStep` gains `hasAvatar`: signed in, email confirmed, avatar chosen, PIN, unlocked. An account with an avatar skips the step; a failed read counts as chosen, so a bad connection never loops back. Confirm email and sign in both check it before the PIN.
- Profile offers the same twelve. The five avatars offered before stay readable, so a choice already saved still shows.

## A3. Sign in on a device, and the PIN

- The PIN stays one per account, where Dreda keeps it (`users/{uid}/private/pin`). Signing in to an account with no PIN goes to `/create-pin?from=sign-in` (or `/pick-avatar?from=sign-in` first): "Set a PIN for this device", "Enter it once more", then "Your PIN is set" with Go to Home. An account with a PIN goes to Enter PIN as before.
- Locked after time away now says "Welcome back, Ama" and "Locked after 5 minutes away." (the time chosen in Security).

## B1. New entry on tablets and computers, with a live preview

- Phones keep the banner and its details panel. From 640 px New entry shows everything: the five kind tiles, the amount card ("Amount", typed on computers, the number pad beside it on tablets), then every field as a white cell in two columns. A cell opens its choices in an `AnchoredMenu` under it. The category set by the item, and "What happened" on a debt, have a dotted outline and cannot be tapped. Computers put the preview on the right; tablets put it below, in two halves, with Save pinned to the foot of the screen.
- Both layouts take their fields from one hook, `features/NewEntry/ui/entryFields.tsx` (`useEntryFields`), so a field's rules live in one place. On wide screens the date and the time are two cells.
- **The preview** is pure: `entities/Money/model/entryPreview.ts` `previewOf(draft, look, now)` gives the row (Part A0's row), its chip, the key facts and **What changes**, each before and after: every wallet that moves, the basket item paid so far with its bar ("Paid in full", "7 000 left", "All in" for income), Bills still due and the payments left, a debt's balance, and Money to move worked out with Home's own `moneyToMove`. To do this, New entry's choices now carry each item's planned amount and due date, and each wallet's locked money (read, not stored).
- Change a field that already had a value and that cell gets a red outline, the preview rows it moves turn pale red, and the fine print says "You changed the wallet. Everything above has been worked out again."
- Not built: the copy button at the top right of the design's header (no brief rule says what it does). "Was it planned?" in place of the Category cell comes with B2.

## B2. Planned, not planned, an emergency; expected or unexpected

- The rules are pure, in `entities/Money/model/budgetKind.ts`: an expense on a basket item is Planned, else Not planned, and a not planned one may be an emergency ("Not planned*"); income on a basket item is Expected, else Unexpected. Planned still means `bucketItem`, as Dreda decides.
- **New optional field** on `transactions`: `emergency: true`, written only on a not planned expense (create and edit; an edit that takes it away deletes the field). Dreda ignores it.
- **New entry.** Phones: "Was it planned?" (or "Did you expect it?") under the kind tiles, and the switch "This was an emergency*" under it. Web and tablet: the question is a cell in place of the category set by the item. Planned asks for basket and item; Not planned and Unexpected ask "What was it?" and the category. The "Not planned" choice has left the basket menu. The preview adds "Unplanned in December" with "15 000* of it was an emergency", and Money to move says which wallet needs what for bills.
- **What was it? is the description.** Dreda's transactions have one text field (`description`), so "What was it?" is that field, and the amount card's "Add a note..." is hidden while it is asked. The design also shows a separate note ("For a fever"); there is nowhere in Dreda's layout to keep a second one, so it is left out.
- **Rows.** An entry in no basket is now named by what it was (its description), with the category as its second line, as the design's rows show ("Airtime", "Phone and internet"). Before this it was named by its category, as Dreda does. The chip is "Not planned*" for an emergency; on computers the "In the budget?" column now also says Expected. Lists end with a key: Planned, Not planned, * An emergency. Details say "Unplanned, an emergency".
- **Transactions filter "Kind"**: Planned, Not planned, Emergencies only, Expected income, Unexpected income. It replaces "In the budget" (Dredda's own; a view saved with it is ignored, not broken). Emergencies only narrows Not planned when both are ticked (`narrowKinds`).
- **Budget.** Unplanned spending gets "4 000* of it was an emergency" and a split bar (red is the emergency part); the unplanned list marks emergencies with an asterisk and a key.
- **Analytics.** "Planned against unplanned spending" splits into planned, not planned and emergencies, and adds "Emergencies took about X a month. A rainy day basket of X would cover them." X is the average of the whole months before this one, from the first month with spending, rounded to 500. "Emergencies only" is also a choice in its In the budget filter.

## B3. Edit a transaction in a side window

- `/edit/{id}` stays its own address. It now draws the Transactions list with Edit transaction as a side window over it (`SidePanel` gained `wide` and `ivory`): nearly the whole width on tablets with the rail still showing, a wide panel on computers, the whole screen on phones with Edit and Preview tabs.
- The form is B1's (cells, anchored pickers, the number pad on tablets and phones). A changed field has a red outline and a "Was ..." chip; the amount card says "Was 6 500". Save changes stays grey and does nothing until something changes. The bin opens the existing delete confirm (`DeleteDialog`), Cancel and the cross close the window.
- The preview is pure: `editPreviewOf(original, draft, look, now)` takes the saved entry back (`applyEntry(..., -1)`), adds the edited one, and gives **Your changes** (old and new, in words) and **What it does**: each wallet ("Gets the 6 500 back"), the basket paid against what was planned, and Money to move. Its test uses the design's figures (Cash bag 35 000 to 41 500, MTN Mobile Money 45 000 to 37 000, Food 48 000 to 49 500 of 76 000, Money to move 26 000 to 34 000). The preview hides with its sidebar button and comes back from the header.
- Saving is unchanged: Dreda's `updateTransactionWithAggregation` and `updateTransferWithAggregation` through `saveEdit`; entries changed from their own page keep `editElsewhere`. In `?preview` the sample's entries open for editing and are never saved.

## C1. Filter groups (and, or)

- Dreda's list engine is unchanged for Dreda: its flat `filters` (all joined by "and") and its `advanced` group still save and apply. Dredda adds an optional `filterTree` to the same saved list view (`users/{uid}/settings/listViews`, and the local copy): `{ join: 'and' | 'or', items: (Rule | { id, join, items: Rule[] })[] }`, one level of groups. When a tree is there, `applyQuery` uses it (`evaluateTree`) in place of `filters` and `advanced`.
- So Dreda still narrows the list sensibly, the top level's plain filters are also written to `filters` while the top level is joined by "and"; with "or" at the top, `filters` is left empty. Once there is no group and the top is "and" again, the tree is dropped and only flat filters remain.
- The Filters panel (`FilterTreePanel`) shows every filter as "Where Kind is ... Not planned", each joining word a small menu, a group as a grey box with "Add a filter to this group", × on each filter and group, "Add a filter", "Add a filter group", "Clear all" and "Showing 6 of 318 transactions". "Add a filter group" also sits under the field list in Add filter.
- With a group the bar shows one chip for the whole rule ("Not planned, and MTN Mobile Money or Cash bag"); on phones "2 filters, one is a group". A saved tree of the wrong shape is ignored. Tests: `test/listFilterTree.test.ts`, with the design's example.

## C2. New basket item from an entry, to the design

- The logic is the same as before: the item is added with Dreda's `createBucketLineItem` (through `saveBasketItem`) and the entry is put into it with `assignTransactionToItem`, in one step. What changed is where and how it shows.
- It now opens over Transactions, as a side window on tablets and computers and the whole screen on phones (`src/screens/Transactions/ItemFromEntry.tsx`), at `/transactions?newItem=1&from={id}`. "New basket item" in the Add to a basket menu opens it. The old address, `/baskets?newItem=1&from={id}`, still works: Baskets sends it on to Transactions. `/baskets?new=1` opens New basket, for the dead end's button.
- Steps: the entry card, then "Which basket?" (baskets of the same kind, with a radio and a line such as "7 items, 132 000 a month", "December, 3 items so far" or "185 000 in January"); then the item filled in from the entry ("Filled in from ..."), as cells changed in place, and **What happens** (the item is added; the entry counts as planned; for spending, "Unplanned in December goes from 26 000 to 18 000", from the month's unplanned total that New entry uses).
- On save it closes on Transactions with "Eating out added to One-time. It now counts as planned." and **Undo**. Undo (`undoItemFromEntry`) is Dreda's `assignTransactionToItem` with no item, then `deleteBucketLineItem` on the item, now empty. An emergency mark on the entry is left as it was throughout.
- The three dead ends as designed: already in a basket (Open the entry), entry deleted (Back to transactions; a transfer or a debt payment counts as this too), and no basket of that kind yet (Cancel, New basket). The step is chosen by the pure `fromEntryState`; `test/moneyItemFromEntry.test.ts` covers all three, the choices and What happens.
- In `?preview` the sample's categories are named differently from the ledger's, so the category falls back to the entry's own category name; with real data the ids are the same.

## D1. First start

- Once per account, after the PIN: four walkthrough screens (`/start/tour/1` to `4`), then Your categories (`/start/categories`), then the first money check-in (`/check-in`). Skip on the walkthrough goes to the categories, Skip on the categories to the check-in, Not now on the check-in to Home.
- State is a new document, `users/{uid}/settings/onboarding` `{ tourDoneAt, tourSkippedAt, categoriesDoneAt, checkInSeenAt }`. `nextStep` gained a `firstStart` fact: an unlocked account goes to `/start/tour/1` while `needsFirstStart(createdAt, onboarding)` holds, that is, the account was made on or after `FIRST_START_FROM` (21 December 2026) and has neither `tourDoneAt` nor `tourSkippedAt`. A read that fails counts as done, so nobody is held at the walkthrough. The start pages send a locked session to unlock first.
- The walkthrough's phones are the design's own screens, exported from the design file to `public/start/`.
- **Fallback:** Dreda's `ensureUserDoc` makes no categories, so "the categories the account starts with" would be none. Your categories therefore gives an account with no categories at all (archived ones included) the design's starter list (12 spending, 4 income) through `seedCategories`, which writes them as any other category (`createCategory`'s fields). Rename in place uses `updateCategory`; × sets Dreda's `archived` with an Undo; "Add a category" is `CategoryDialog`.
- Tests: `test/sessionNextStep.test.ts` (first start in `nextStep`, `needsFirstStart`, the steps).

## D2. Money check-in (survey)

- Eight questions, version `v1`, in `src/entities/CheckIn/model/checkIn.ts`; scale answers stored 0 to 4, the written one optional and up to 300 characters. The fourth question names 50 000 FCFA through the app's amount format; D4 converts it with the rest.
- Data: `users/{uid}/checkins/{id}` `{ kind, version, dueAt, status, answers, doneAt, snoozedUntil, assignedBy }`. The `start` one is made at first start (Keep these or Skip on the categories). When one is done or skipped the next is made: account creation + 3 months, + 6 months, + 12 months, then 6 months after each (`nextCheckIn`). One with `assignedBy: 'team'` shows the same way but does not move the schedule.
- Due: Home shows "Your 3-month check-in" over itself when one is `due`, its day has come and it is not put off; Not now sets `snoozedUntil` three days on. Skip inside the survey sets `skipped`. In `?preview` the dialog shows with `&checkin`.
- Since you started (`/check-in/since`) compares the latest done check-in with the start for questions 1, 2, 3 and 5, Then and Now bars, an arrow when it got better (for question 3, lower is better).
- Settings, Money check-in opens `/check-in`: the due one (even if put off), or the last results when none is due.
- Tests: `test/checkInSchedule.test.ts`.

## D3. Request a feature

- Settings now lists Money check-in and Request a feature (Currency comes with D4). Request a feature (`/settings/feature-request`): Name it, How you wish it would work, How you do it today, Where in Dredda? (optional: Transactions, Debts, Baskets, Wallets, Somewhere new; tap again to clear), "You can email me about this request" (ticked to start). Send request opens Your requests (`/settings/feature-requests`) with "Thanks. We got your request."
- Data: `users/{uid}/featureRequests/{id}` `{ title, wish, today, area, mayContact, status: 'received', createdAt }`, trimmed and within their lengths (`requestInput`). Only the team changes `status` (planned, built), through the Admin SDK; the rules (Part E) refuse a client update that changes it.
- In `?preview` two sample requests show, and one sent is kept for the visit only.
- Tests: `test/featureRequest.test.ts`.

## D4. Currency

- Built on Dreda's currency code as it was: every amount stays in its own currency, `settings.defaultCurrency` (home) and `settings.displayCurrency`, `exchangeRates/{code}.rateToBase`, and conversion only for display (`currency.ts`). Added there: `dayKey`, `rateOn`, `toDisplayAt`, `ratesFromMarket`, `frozenRate`, `exchangeRateToBase`, `againstMarket`; `CurrencyContext` gained `history` (rateHistory by day), read by `useCurrencyContext`.
- **Daily rates:** `refreshDailyRates` (entities/Currency) runs once a day per account, on the first app open, from the app shell. When `rateHistory/{yyyy-MM-dd}` for today is missing it fetches `https://open.er-api.com/v6/latest/{home}` and, in one batch, writes `exchangeRates/{code}` (Dreda's fields, `notes: 'Market rate, open.er-api.com'`) and `rateHistory/{day}` `{ rates, source: 'market' }`, for the codes in `viewmodels/currencies.ts`. A failed fetch writes nothing, so the last rates stay. Rates typed by hand stay possible as in Dreda, but the next day's fetch overwrites them.
- **Freezing the rate:** new optional fields on transactions and transfers, `rateToBase`, `rateSource`, `exchangeId`, written by Dreda's create writes through a new optional `rate` input. New entries and transfers saved from New entry get them through `rateFor` when the wallet is not in the home currency (one wallet read per save; the exchanges are read only then). Not yet frozen: basket payments, debt and investment entries, imports; these convert at the day's market rate, which is what an entry without a rate gets anyway.
- **Showing amounts:** the ledger (Transactions, Home's recent list, entry rows) converts each entry with `toDisplayAt` at its own day and kept rate. Balances, Home's total and the rest use today's rates through Dreda's `toDisplay`, as the brief says for "now" figures; month totals in Budget also still use today's rate. An amount already in the display currency is never converted; a missing rate shows the native amount, as Dreda does. The unit after shown amounts follows the display currency (`setDisplayUnit`, `unit()`: FCFA for XAF, else the code); inputs typed in a wallet's own currency (New entry, basket amounts) still say FCFA.
- **Exchanges:** Record an exchange (`/settings/currency/exchange`) writes, in one transaction, a transfer through Dreda's `writeTransferContribution` with new optional `toAmount`, `toCurrency` (the destination is credited `toAmount`; Dreda's transfer edit and delete reverse `toAmount` when present, and an edit keeps it), and `exchanges/{id}` `{ date, fromAccountId, fromAmount, fromCurrency, toAccountId, toAmount, toCurrency, rateToBase, transferId }`. `rateToBase` is what one unit got cost in the home currency. Editing or deleting the transfer does not change the exchange document.
- **Screens:** Settings, Currency (`/settings/currency`, after Categories): Show amounts in with Change (anchored picker with search; "Where you are" from the time zone), Home currency, the two rules, Your exchanges. Preferences loses its fixed "Currency: FCFA" row. The banner sits above every signed-in page while the display currency is not the home one, with Back to the home currency. In `?preview`, `&currency=NGN` shows the banner and unit; the sample figures are not converted.
- Tests: `test/currencyDayRates.test.ts`.

## D5. Landing page

- `src/screens/Landing` was rebuilt from frames 424880 / 426560 / 428558 on 20 December (commit 45bea71); checked again against them on phone, tablet and web, and against the handover's section order. No small tags above headings; the hero pill reads "Made for people who care about their spending".
- Motion matches frame 447840 through `shared/motion/tokens.ts`: sections fade up 24 px over 450 ms (`reveal`, `revealFrom`), hero lines 60 ms apart (`headlineStep`), the window lifts (`windowFrom`), floating cards drift in (`driftFrom`) then bob 6 px over 6 s (`bob`), phones rise in their tiles (`phoneFrom`), figures count up (`CountUp`). `MotionConfig reducedMotion="user"` leaves a plain fade.
- The quote keeps the design's text and is marked in `content.ts` as a placeholder to replace before launch. It shows in development only; the built site leaves the section out until there is a real quote, so a made-up quote never goes live.
- The currency question now says what D4 does.

## E. Firestore rules

- Added to `firestore.rules`, owner only like the other blocks: `settings/onboarding` (read, write; `settings/{docId}` already allowed it), `checkins/{id}` (read, create; update only while `assignedBy` and `kind` stay as they were; no delete), `featureRequests/{id}` (read; create only as `received`; update only with `status` unchanged; no delete), `exchanges/{id}` and `rateHistory/{day}` (read, write). Top level: `emailCodes/{uid}` with no client access.
- The em dashes in the comments that came from Dreda are now commas.
- Deployed with `firebase deploy --only firestore` to `dredda-2bcb5` on 21 December 2026, after checking the project.

## Bring your Dreda data (21 December 2026)

Settings, Import data now asks what to import: **A bank or mobile money statement (CSV)** (the import as it was) or **Your Dreda data**, the zip Dreda makes in Settings, Data, Move to Dredda (format `dreda-transfer` v1, `reference/dreda/DREDA-TRANSFER-FORMAT.md`). Four steps on the `StepBar`: File, Check, Bring in, Done.

- **Code.** Pure: `src/entities/Money/model/dredaTransfer/` (`format`, `encode` and `csv` ported from Dreda as they are, `zipRead`, `package`, `controls` from Dreda's `manifest.ts`, `checks`, `plan`, `stats`, `prove`, `compare`, `build` from Dreda's `build.ts`). Firestore: `src/entities/Money/api/dredaTransferWrites.ts`. Screens: `src/screens/Settings/ImportData.tsx`, `DredaImport.tsx`; Full backup in `ExportSection.tsx`. Tests: `test/dredaTransfer.test.ts` (golden package), `test/rules/dredaImportRules.test.ts` and `dredaImportFlow.test.ts` (the whole import and Undo on the emulator, `npm run test:rules`).
- **File.** The zip is read through its central directory (stored and deflate, through `DecompressionStream('deflate-raw')`). Format, version, the file list, every header, count, path and SHA-256 are checked; a changed file stops with "This file was changed after Dreda made it. Export it again from Dreda and use that file as it is." Zip bytes are never compared.
- **Check.** Counts per collection, Dreda's warnings in words (unknown kinds show kind, path, field and detail), records in an older shape, the starter wallets and categories that will be archived, and what stops the import: a time zone or currency that differs while Dredda's account is in use, ledger records the rules refuse, missing links, an ID already used for a different record, a migration ID already used for a different fix, an earlier import that can still be undone. If Dredda already has records, "Bring them in alongside" must be ticked, with possible doubles (same day, amount and wallet) listed. Records already there and the same are skipped, so a second run writes nothing.
- **Bring in.** In the format's write order, in batches of at most 400, with progress. Refs are claimed through `claims.ts` around each refs batch. Stats (`stats/home`, `statsMonthly`) are rebuilt from the records, then everything is read back and proved.
- **Done.** "Everything matches", or each difference (Dreda's figure and Dredda's). The report downloads as CSV. Undo, or Keep this import (with differences, only after ticking that they were read). The run is recorded in `users/{uid}/migrations/00-dreda-import`; an earlier record moves to `00-dreda-import-<batchId>`. An import that stopped half way, or was never kept, is offered on the File step the next time.
- **Undo.** Deletes the batch and its ref claims, puts back what was archived or replaced, and rebuilds the stats (a month left with no entries goes to 0). It refuses, touching nothing, while an entry added since the import uses an imported wallet, category, basket or debt.

### Every field the import changes, and why

| Field | Where | Why |
| --- | --- | --- |
| `dredaImport` | every record written | Set to the run's batch ID. Undo finds the batch by it, and the rules allow the older-shape creates and Undo's deletes only for this batch. |
| `createdBy` | records that have it, and transactions, transfers, allocations and overspend explanations | Set to the signed-in user: the rules require it on those creates, and Dreda's uid is not Dredda's. |
| `uid` | records that have it | Set to the signed-in user, for the same reason. |
| `archived` | Dredda's starter wallets and categories with no entries and the same name as one from Dreda | Set to `true` so they are not kept twice; Undo sets it back to `false`. |
| `settings/app`, `finance`, `moves`, `notifications` | settings | Merged with Dreda's keys. The values before are kept in the import record; Undo puts them back (or deletes a document that was not there). |
| `accounts/unjustified` | the Unaccounted wallet | Dreda's replaces Dredda's when Dredda's has no entries; the one before is kept in the record and put back by Undo. |
| `exchangeRates/*`, `rateHistory/*` | rates Dredda already has | Every account has rates from sign up and the daily update, so the file's take their place rather than stop the import. The ones before are kept in the record; Undo puts them back unless a newer daily update has written over them. |
| `goals/debt-repayments`, `categories/debt-repayments`, `categories/investments`, `categories/investment-returns` | containers both apps make under the same ID | Dreda's details are merged over Dredda's; what Dredda keeps inside stays and the basket's totals are worked out again from both. The ones before are kept in the record; Undo puts them back. A new fixed ID in Dredda must join `MANAGED` in `dredaTransfer/format.ts`. |
| `stats/home`, `statsMonthly/*` | stats | Rebuilt from all the records after the import and after Undo. |

Nothing else is changed: every ID, amount, date (to the microsecond Firestore keeps) and link comes across as Dreda wrote it.

### Rules (`firestore.rules`)

- `importing()`: a create may skip the field checks when its `dredaImport` is the batch of `migrations/00-dreda-import` and that record's `status` is `running`. Only on allocations, overspendJustifications, transactionTemplates, plannedPayments, budgetMonths, paymentQueue, savingsGoals, incomeLines, moveResolutions and goals; never on the ledger (transactions, transfers, debts and their repayments, basket items, refs), whose records must pass the rules as they are.
- `importUndo()`: a delete is allowed when the document's `dredaImport` is the record's batch and the record is still `undoable`. On accounts, categories, allocations, overspendJustifications, plannedPayments, budgetMonths, paymentQueue, migrations, goals, incomeLines, savingsGoals and refs (where deletes were refused), so Undo can take out everything it brought in.
- `migrations/00-dreda-import` cannot go back from `undoable: false` to `true` for the same batch, so Keep is final.
- Tested on the emulator: Undo deletes only the batch, ordinary edits still work, older-shape creates only for the running batch and never in the ledger, and Keep ends both exceptions.

### Decisions

- `budgetRules` and `budgetPlans` are counted and their figures checked, but not written: nothing in Dredda reads them and the rules refuse them. `statsBudgetProgress` is compared, not written.
- Records in an older shape outside the ledger (the golden package has six) are listed on Check and brought in as they are, through `importing()`.
- Dreda's migration records keep their IDs; one Dredda knows (`flowTypesV1`) at another version stops the import.
- Times compare to the microsecond, because Firestore keeps no more.
- Only the stats figures Dreda stored are compared; a category Dreda never stored a figure for is not.
- The golden package proves everything except one figure: the September 2026 old budget rule `br-1` stores 150000 spent, but the package has no September entries behind it. It is shown as a difference to read.

### Full backup

Settings, Export data, **Make a full backup**: every money collection, all time, in the same format, with Dredda's three more collections (investments, exchanges, rateHistory; the Dredda section of `DREDA-TRANSFER-FORMAT.md`). It comes back through Your Dreda data. The import's own records (`00-dreda-import`) are left out: they are about Undo on that account. `test/dredaTransfer.test.ts` checks that Dredda's writer remakes the golden package's files byte for byte and that a backup round-trips.

### Also in this branch

- Statement import: a Type column, ID columns never guessed as anything else, an unknown wallet name is a problem, new categories can be created or left blank, savings transfers, rows on frozen wallets listed and left out.
- Export stamps times in the Settings time zone.
- Debts paid from another loan (Dreda's older `paidFrom` kind) show as "Paid from another loan" and keep the loan unless a wallet is chosen.

## The ledger, L4 to L8: the app on it, and the move (1 January 2027)

No page, hook or form reads or writes an old money collection any more. Only the move and its backup read them.

### How the pages read and save

- **Reading.** The kit asked for each page to be rebuilt on the ledger's own figures. Instead, `pageRecords()` (`src/core/ledger/view/records.ts`) gives the pages the shapes they already knew, made in memory from the ledger and never saved. One place to get right, and no page changed its figures by accident: `npm run ledger:pages -- <zip> [answers.json]` lists what the pages would show before and after. It goes at L10, page by page.
- **Saving.** Every save is a `Draft` (`src/core/ledger/client`): all of it or none, through the store, with Undo. The write functions keep the names and arguments the forms call.
- A save can touch 18 wallets and months at most (a limit of the rules), so a large import or a large delete goes in parts.

### New on the pages

- **Charges** have their own field. They leave the wallet, count as a cost of the month, and are never part of what a line was paid.
- **How do you spend this?** on a basket line: all at once, bit by bit (with the days it is spent on), or only if needed. Bit by bit shows about how much a day is left, and is never late.
- **Sections** on a basket page: by rhythm, then bit by bit, then only if needed, then one time. One kind alone has no heading.
- **Not planned** asks what kind it was: an emergency, necessary, or could have waited.
- **Is this another one?** when an entry looks like one already saved.
- **Undo** after a delete.
- **Unexplained money** is kept per wallet, and is explained or accepted in Settings. There is no wallet called Unaccounted.
- **A wallet whose total does not match its entries** is said at the top of the page.

### Debts and the budget

- **Money lent is never spending** (James, 1 January 2027: money that comes back cannot be judged like money that is gone). It is not in Expenses, Unplanned, Analytics or a basket, and nothing asks whether it was planned. When it is paid back it is not income either, except its interest. Budget shows it on a line of its own, "Lent, coming back", so the month still adds up. Its charges are spending.
- **Where it is said.** New entry and Edit, Expense: "I am lending this, it comes back", or "It comes back" beside An emergency, Necessary and Could have waited. It asks who, and when it comes back, and makes the debt owed to you. An old expense turned into a loan keeps its entry.
- Lists say what an entry of a debt is: Lent, Paid back to you, Borrowed, Debt repayment. They said Not planned or Unexpected before.
- `debtPart` and `lentInterest` on an entry (`view/records.ts`) carry this to the pages, and `buildMonthBudget` keeps the two sums apart (`flows.lent`, `flows.lentBack`).
- The automatic move makes "Loan to", "Lent to" and "Money lent" into debts owed to the person, and lists each one.
- A repayment of one's own debt is planned spending, as before.
- Money put into an investment outside any basket still counts as unplanned on Budget.
- "Left over" has two figures in a past month when savings were taken out: the card counts what came back, the chart does not. That is how it was before the ledger, and it was left.

### The move

- `src/processes/LedgerGate` stands in front of every signed-in page. An account with old records sees the move. A new account gets an empty ledger. An account with a ledger sees nothing.
- **Nobody is asked anything** (James, 1 January 2027). It starts by itself and shows one bar. In this order: gather the old records from the server, convert, write a ledger marked `moving`, read it back **from the server**, compare it record by record, run the proof on what was read, then open it in one transaction.
- **What would have been a question is settled** (`src/core/ledger/move/settle.ts`), only in ways that change no wallet's balance. An expense paid from Unaccounted goes to the wallet whose later count was short by enough, else the one used most. A loan repaid in full whose debt was deleted gets the debt back, closed. One with money left is never made up. Each thing settled is listed in Settings, Unexplained money, until the person says it is fine.
- It tries three times by itself, waits for a connection when there is none, and runs once however many tabs are open. It stops only when the proof fails, or an old entry cannot be saved without changing a balance. The old records are then as they were.
- `NEXT_PUBLIC_MOVE_ANSWERS=true` asks for an answers file first. It is for James's own move, from his computer, and is never set on the live app.
- No backup is offered before the move: the old records stay where they are.
- Batches are of 250, not 400: some records are large.
- A move that stopped is cleared and started again. Two devices cannot both open one.
- **A full backup** is now of the ledger. It can be brought into an account with nothing in it, through the same steps. A zip from the old app, or from Dreda, can too.
- **The old collections close for a person when they move**, not before (`notMoved` in `firestore.rules`, 1 January 2027). They were going to be read only for everyone from the deploy, which would have stopped a phone still on the old app and thrown away what it had kept offline. A move first sends what this device has waiting, then sets `users.movingSince`, which closes them for ten minutes; an open ledger closes them for good. `/buckets`, which the Projects hub uses, was left as it was. **Not deployed.**

### Changed from the kit

- `schema.ts` and `types.ts` gained `MonthRecord.settled` and `Check.undoneAt`.
- The rules let a `moving` ledger be cleared whole, and let its history name other people.
- A basket's own lines can be deleted in the save that deletes the basket.

### Checked

- `npm test` and the rules tests (`npm run test:rules`), which cover a move stopped half way, a failed proof, a record altered on the way, a second device, an old tab trying to save, an empty account, and a backup brought back equal.
- The whole move in a real browser, on the emulator, with the private backup. Every page opened at phone width, and the main ones at laptop width. To do it again: `scripts/ledger/emulator.ts` says how.

### Found on the way

- Opening a second tab signed the first one out, once, after signing in with Remember me. Sign in now saves to the store Firebase looks in first.

### Left for later

- **L9**, each designed before it is built: baskets inside baskets, paying yourself back, closing a month, sharing. The sums for the first are in L1. No page shows them.
- **L10**, at least a month after the move: the old code, `pageRecords()`, and the old rules. Old records are never deleted by the app.

## The ledger, L0 and L1: getting ready and the sums (1 January 2027)

Dredda's new database (`docs/build-kit/ledger/LEDGER-BUILD-KIT.md`), branch `build/ledger`. Starting point: 757 tests passing at `5bacb2d`. Nothing in the app uses the ledger yet.

- **`src/core/ledger/`**, pure: `types` (every record), `days` (days as text, so none shifts with a time zone), `make` (each record with every field filled), `book` (the records with their lookups), `entries` (what an entry does to wallets, and why one is refused), `periods` (due days, and which one a payment pays), `figures` (balances, goals, debts, investments, sources, months, unexplained money), `lineState` (what a line says: issue 34's rule), `basketFigures` (a month of a basket, with the baskets inside it).
- **Tests.** `test/ledgerCases.test.ts` has the 41 trial cases by name; `test/ledgerSums.test.ts` the rest. `test/fixtures/ledgerKit.ts` is a small ledger to write cases with.

Decided while building:

- Amounts keep 2 decimals in every currency: some franc wallets hold centimes, and rounding to whole francs would move their balances.
- An entry in another currency than its line is refused until it says how much of the line it pays (`forAmount`).
- The lender's own figure for interest wins over the one worked out, and what is owed moves with it.
- Interest others pay you is income. What they borrowed is not.
- Starts and write-offs (already owed, before Dredda, kept by the lender, written off, let go) pay no due day: they change what is left, not whether a repayment was made.
- A payment named for a later month is paid ahead, not a mismatch.
- A quarterly or yearly line can be paid up to 45 or 180 days from its due day without naming it.
- An amount with no known exchange rate is left out and listed (`unrated`), never counted as 0 in silence.
- The case "loan received, spent, repaid" gives 154 000 left, not the trial's 160 000. The trial was handed 10 000 of interest from outside; here only the 4 000 the lender said was paid is known.

## The ledger, L3: the conversion and the proof (1 January 2027)

`src/core/ledger/move/`, pure. `convert` turns the old records into a ledger, `prove` compares the two, and `npm run ledger:try -- <zip> [answers.json]` runs both on a backup and writes a report beside it. It reads two files and writes one. It never opens Firestore.

- **Run on the real backup:** no difference without a reason. Wallets, debts, records, links, plans and due days all match. The figures are in the private report only.
- **Tests.** `test/ledgerMove.test.ts`, on made-up records (`test/fixtures/oldRecordsKit.ts`) and the golden package. Some of the golden package's records are shapes the app never wrote: one plan move has no readable ends, and one exchange has a single amount. The first is listed and stays in the backup. The second must be answered.

Changed in the sums because of it:

- `Item.paidBy` is dated. Today's "from this month on" can change who pays a line.
- A month planned outside a line's own months (an extra month of a quarterly bill) makes a due day there.
- A share of a wallet counts in what a savings basket holds.
- An edit to an entry keeps its link to a line deleted since. A new entry still cannot link to one.

Decided while building:

- A repayment goes to the planned one it answered (`scheduled[].repaymentId`), else to the debt's own repayments line. A repayment line nothing plans and nobody paid is not brought across (issue 32).
- A month that was finished for less than planned becomes a closed month, so nothing old turns up as late.
- Lines in an archived basket plan nothing after their last payment.
- A repeating basket's last month counts whole, as it does today. A one-time basket's date does not stop its lines.
- An early check that kept no detail is dated up to the last such check, or the day its money was cleared. An explained expense after that lowers a later check's part.
- A gap explained in full is kept as deleted, with the steps in its history.
- Two payments cannot answer the same day of a weekly or daily line. The second says it matches no due day.
- "Everything left" on a planned repayment comes across as what is left that day, as an amount. The report lists each one.
- Quick entries become template lines in an archived basket called Quick entries.
- `refs` are not written: the ledger links by ID.
- More returned than the days it answers, and more repaid than borrowed, are asked about. Neither stops the move.

After the first report:

- Every day an investment paid has a payment of its own. A day the old app only marked as already in the wallets gets an off book return that names it. `duesOf` counts a `before_dredda` return when it names its day. Without one it still pays no day.
- A recorded return that turns out to be for a day already marked as in the wallets counts once: the off book one is not made.
- More repaid than borrowed can be charges (`extraRepaid`): the repayment goes down by it and its fee goes up, so the wallet does not move.

Not in the backup, so not tried: settings, profile, preferences, daily check-ins, and notifications.

## The ledger, L2: saving, reading and the rules (1 January 2027)

- **`src/core/ledger/store/`**: `write` (every save, one transaction each), `listen` (keeps the open ledger up to date), `paths`. Use it through `@/src/core/ledger/store`. ESLint refuses a path to `ledgers` anywhere else.
- **`src/entities/Ledger`**: `LedgerProvider` and `useLedgerData()`. Nothing uses it yet, so it is not in `Providers` until L4: until then it would only cost reads.
- **`firestore.rules`**, `/ledgers`. The old rules stay. One of them changed: a person can set the `ledgerId` that opens, if they are in that ledger. **Not deployed.**
- **Tests.** `test/rules/ledgerStore.test.ts` (18, on the emulator) and `test/ledgerStore.test.ts` (6). Nine of the rules were broken on purpose, and a test caught each.

Found by the tests, and fixed:

- The kit's rule refused an entry moved to another wallet, because the wallet it left was no longer on it.
- When two people edit one entry at the same moment, the rules can refuse the second before Firestore tries it again. The store tries once more, so the person is told "Someone else changed this. Look again."
- Money saved towards a goal with no due day was missing from that month's figures (`basketFigures`).

Decided while building:

- Explaining missing money never moves the balance that was counted, whatever the entry's amount. Explaining 7 000 when 5 000 is missing leaves 2 000 extra. Deleting the entry puts it back.
- Missing money found in a month that is now closed can still be explained. The closed month stays as it is, and a second unexplained entry today cancels that part.
- Money a check found cannot be edited or deleted, only explained or accepted.
- A check is refused when something was recorded while the person was counting.
- A group is deleted and restored whole, even when only one of it is named.
- A closed month stays closed. Only what was put off in it can change.
- Not checked by the rules, only by the store: the sums, that a line exists, and that an edit wrote its history.
