# Dredda build kit: the money ledger and income tracking

Written 21 December 2026 for Claude Code. This kit turns Dredda's money side into the model in `Audit/Dreda money logic brief.pdf` (the brief), fixes what the audit of 21 December found, and adds income tracking. `BUILD-PROMPT.md` beside this file is the message that hands one group at a time to the coding agent.

Every product decision is made in section 2. Do not stop to ask. Where something cannot work as written, take the fallback given, note it in `docs/PORTING.md` and carry on.

---

## 1. How to work

1. Read `CLAUDE.md`, `docs/ARCHITECTURE.md`, the brief (`Audit/Dreda money logic brief.pdf`), then this kit. Where the brief and this kit differ, this kit wins: section 2 says why.
2. Build one group at a time, in order (M1 to M7). Within a group, build the parts in order.
3. After each part: `npm run typecheck`, `npm run lint`, `npm test`, then commit on a branch named `build/money-<group>` with a plain message (for example `M1.4: refuse debt overpayments`). Run `npm run build` at the end of each group.
4. Add a short section per part to `docs/PORTING.md`: what was built, which functions changed, any new or removed field.
5. Every change to stored data is a **migration**: a script in `scripts/migrations/` named `NN-what.ts` (for example `03-entry-status.ts`). It records itself in `users/{uid}/migrations/{name}` with the date and the counts it changed, does nothing when run a second time, and has a test for its pure part. Run it against the test-drive account (`npm run seed:demo`) before committing.
6. After each group from M3 onwards, run the balance audit (`src/core/shared/firestore/auditReport.ts`) on the test-drive account. Every wallet must agree before the next group starts.
7. Keep every standing rule: UK English, no em dashes anywhere, tokens instead of raw values, Motion for movement, one main heading per page.
8. **Every migration joins the upgrade chain.** Dreda's data comes in through Settings, Import data, Your Dreda data (`src/entities/Money/model/dredaTransfer/`), in Dreda's shape as it was exported. A new migration must also upgrade records brought in that way: add its ID and version to `KNOWN_MIGRATIONS` in `dredaTransfer/checks.ts`, make it run on imported records, and add a test that imports the golden package (`test/fixtures/dreda-transfer-v1/`), runs the migration and checks the proof still says everything matches. A shape change that the import or the Full backup does not follow is not finished.

### Before you start

- **Commit the open work.** The folder holds uncommitted changes to `CLAUDE.md`, `docs/ARCHITECTURE.md` and the CSV import (transfers on import). Commit them on the current build branch first, with the message `CSV import reads transfers; Dredda has its own data`.
- **Delete** the empty file `.claude-write-test` in the folder root.
- **No compatibility with Dreda's database.** Dredda has its own database (`dredda-2bcb5`). Data comes across from Dreda by upload only (Settings, Import data: Your Dreda data). Field names may change; each change has a migration.
- **Firebase plan.** Stay on Spark. The browser does the calculation when the user commits, inside a Firestore transaction, and the rules protect the ledger. Route handlers under `app/api/` with `firebase-admin` are used only where named (invite codes).

---

## 2. Decisions this kit takes

| # | Question | Decision | Why |
|---|---|---|---|
| D1 | Shared totals and the "below 0" check | Keep one stored figure per wallet, `currentBalance`, written only in the same transaction as the entry that changes it. Firestore serialises two devices on it. | Rule 3 needs it, and it keeps balances cheap to read. The brief's "no shared total" line is dropped. |
| D2 | Months never closed | When a month is first opened, Dredda writes an automatic **checkpoint** per wallet (closing balance of the month before). Closing a month is a separate review by the user. | The balance stays "last checkpoint + entries since" even if the user never closes a month. |
| D3 | Expense below 0 (brief rule 3) | Refused, as the brief says, unless the wallet allows overdraft. | James's brief. |
| D4 | Debt overpayment (brief rule 9) | Refused, as the brief says. | James's brief. |
| D5 | Goals in the everyday wallet | A new record, the **earmark**: an amount held for a goal inside one wallet, with no money moving. Transfers to another wallet stay as the brief says. | A transfer from a wallet to itself breaks rule 4. |
| D6 | Goal figures | Held for a goal = saved (transfers in and earmarks) − taken back − used. | The brief's formula left out money spent on the goal. |
| D7 | Explaining unexplained money | Cancel the adjustment and record a smaller one for what is still unexplained. | Entries are cancelled whole, never in part. |
| D8 | What counts as income and spending | Amounts borrowed, lent, repaid as principal, put into an investment, and adjustments stay out of income and spending totals. Interest paid, investment returns, transfer fees and goal spending count. | Otherwise loans and adjustments inflate every month figure. |
| D9 | "From now on" | Changes the template and the open month's plan. | Otherwise an edit on the 5th shows nothing this month. |
| D10 | Month plan lines when two devices open a month | Each line's id is `<itemId>__<yyyy-mm>`, created only if missing, in a transaction. | No duplicate copies. |
| D11 | Stored `month` on entries | Kept, worked out in the Settings time zone. | The rules need it to refuse entries in a closed month. The brief listed it for removal. |
| D12 | Income left at the end of a month | Carried over as its own source: "Salary, December, carried over". The next month's plan lists it with what is left, so it gets assigned. | James, 21 December 2026: the idea is to have no leftovers. |
| D13 | Bonuses and loans spent over months | A source stays open until it is used up or the user closes it. A monthly income's source closes with its month and carries over (D12). | A quarterly bonus is spent over three months. |
| D14 | One expense from two sources | Not allowed. Record two entries. | Keeps entries simple and append-only. |
| D15 | Spending more than a source brought in | Accepted, and the source shows as short. | It records what really happened. |
| D16 | Where invite codes are checked | A route handler, `app/api/invite/redeem`, with `firebase-admin`. Fallback without a service account: rules that let a new user create `users/{uid}` only in a batch that also marks an unused code as used. | Used once, checked in the database (brief rule 15). |

---

## 3. Group M1. Fix and protect

Wrong money first, before anything is restructured. No data shape changes except where named.

### M1.1 Invite codes

- Collection `inviteCodes/{code}` at the top level: `createdAt`, `createdBy`, `usedBy: string | null`, `usedAt`, `note`. No client read or write (`allow read, write: if false;`).
- `app/api/invite/redeem` (POST `{ code }`, with the user's ID token): in an Admin transaction, check the code exists and `usedBy` is null, set `usedBy` and `usedAt`, and set `users/{uid}.invited = true`. Errors: "This code does not exist." and "This code has been used."
- Sign up asks for the code before the email step. `ensureUserDoc` creates the user doc only after redeem succeeds. The rules refuse to create `users/{uid}` unless `invited == true` is set by the server (or the batch fallback in D16).
- A script `scripts/makeInviteCodes.ts N` prints N new codes (8 characters, no 0, O, 1 or I).
- Tests: the code format, and the redeem model (unused, used, missing).

### M1.2 Transfers in two currencies

- In `writeTransferContribution`: refuse when `fromAccountId === toAccountId` ("A transfer needs two different wallets."). Refuse when the two wallets' currencies differ and `toAmount` is missing ("Give the amount received too."). Always write `toAmount` (equal to `amount` when the currencies match) and `toCurrency`.
- In `updateTransferWithAggregation`: take `toAmount` from the input; today it keeps the old one even when the amount changes.
- Rules: on `transfers`, `fromAccountId != toAccountId` and `amount > 0`.
- Tests: same wallet refused, missing received amount refused, edit moves the received amount.

### M1.3 Transfer fees count as spending

- One helper, `spendingOf(entries, transfers)` in `src/core/shared/budget/monthTotals.ts`, that adds each transfer's `charges` to spending in a "Transfer fees" category. Every figure of spending reads through it: month figures, analytics (`entities/Money/model/analytics.ts`), the wallet page, Home.
- Tests: a month with one fee shows it in spending and in the category split.

### M1.4 Debts

- Repayments on money owed to the user are already income. Add a test that pins it.
- Refuse a repayment larger than what is left (D4), in `recordRepaymentWrite` and in the Debts forms: "Only 120,000 is left on this debt."
- Tests: equal to what is left is accepted, one more is refused.

### M1.5 Months in the Settings time zone

- Replace `monthKey(date)` in `aggregation.ts` (device clock) and `deviceTimeZone()` with the time zone in `settings` (`timezone`), passed in from the caller as the time functions in `viewmodels/transactionTime.ts` already allow. One function, `monthOf(date, timeZone)`, used by every write.
- Migration `01-month-in-settings-zone.ts`: rewrite `month` on entries whose stored month differs from the month in the Settings time zone, and move their share of the month figures.
- Tests: 23:30 on 31 December in Douala is December even on a device set to UTC+3.

### M1.6 Save time

- `createdAt` becomes the save time (`serverTimestamp()`), not the entry's date. `date` and `occurredAt` keep the entry's own time. `updatedAt` is set on every save.
- Before changing it, find every reader of `createdAt` on transactions, transfers and repayments (`debt/interest.ts` orders same-day repayments by it) and point them at `occurredAt ?? date` where they mean the entry's time.
- No migration: old entries keep their value.

### M1.7 Stop writing totals nothing reads

- Remove the writes to `stats/home` and `statsMonthly/{month}` from `writeTransactionContribution`, `writeTransferContribution`, the update and delete paths, and `debt/walletEffectRun.ts`.
- `auditReport.ts` sums the entries for its 12 months instead of reading `statsMonthly`.
- Leave the stored documents in place; M7 deletes them.

### M1.8 Stop mirroring payments on basket items

- Remove `syncLinkedItemPayment` and every call. Anything that reads an item's `payments` or `actualAmount` reads the entries linked through `bucketItem` instead (one query on `bucketItem.itemId`, already indexed or add the index).
- Tests: an item's paid amount comes from its linked entries.

Done when: all M1 tests pass, the balance audit agrees on the test-drive account, and sign up needs a code.

---

## 4. Group M2. Income tracking

Builds on today's fields so users get it now. M5 moves it onto stored month plans. Design: the doc "Income tracking in the new ledger" (21 December 2026); the parts below are complete without it.

**Terms.** A **source** is one receipt of money that spending is traced back to: an income occurrence (one expected receipt of an income line, "Salary, December 2026"), a one-off income (money in with no plan), or a loan (a debt the user received). A source holds no money. Wallets hold money; the source says whose money it was.

### M2.1 Paid from on New entry

- Design frames 272287, 272288, 272289 ("Expense, paid from income"). Open them with Figcraft before building.
- New entry (all sizes) and the edit window get a **Paid from** field on expenses, savings and transfers into savings. It writes `fundingLineId` (an income line id, or `debt:<debtId>` for a loan, or `null` for "Not from an income") and `fundingSource`.
- Default, in this order: the basket item's funding link for the entry's month (`fundingSource: 'item'`); otherwise the open source with the most left that came into the entry's wallet this month (`'suggested'`); otherwise none. A choice by the user writes `'user'`.
- The choices list each open source with what is left: "Salary, December: 82,000 left". Use `incomeLedger()` (`src/core/viewmodels/plans/incomeLedger.ts`) for what is left.
- A transfer between everyday wallets has no Paid from.
- A source can be chosen only after money from it has arrived (an income entry linked to its line, or the loan's income).
- Tests: each default case, and the list of open sources.

### M2.2 The income page

- One page per income line and per loan: `/budget/income/[lineId]` and a tab on the debt page for loans. Reached from Budget's income lines, Home's income card and the Debts page.
- It shows, for the chosen month (a loan: since it arrived): expected, received (dates and wallets), planned from it, not yet planned, each planned use with planned, spent from it and left on the line, spent off plan, saved from it, and left. Under them, the deviations in words. All of it is `incomeLedger()`.
- Layout: follow the Budget item page (`src/screens/Budget/ItemScreen.tsx`): a figures card, then the uses as rows, then deviations. No new design is needed; match the nearest existing screen.
- Tests: `incomeLedger` already has tests; add one for the loan case and one for "saved from it".

### M2.3 Carried over (D12)

- At the start of a new month, every monthly income source from the month before with money left shows as "Salary, December, carried over" with what is left. It is the same source (same line id and month), labelled carried over; no entry is written.
- The month plan's income section lists carried-over sources under the month's own income, with what is left, so plan lines can be linked to them. Budget shows "35,000 carried over, not yet planned" until it is linked.
- Bonuses and loans stay open until used up or closed by the user (D13): a "Close this source" action on the income page marks it closed; what is left is then free money in the wallet.
- Tests: December's left appears in January; a closed source does not.

### M2.4 Import and export

- Export: the Transactions sheet gains a "Paid from" column (the source's name). Import reads it back by name (income line or loan), and a blank cell means none.
- Tests in `test/moneyCsvImport.test.ts` and `test/moneyExportData.test.ts`.

Done when: an expense can say what it was paid from, each income has a page, and December's leftover shows in January.

---

## 5. Group M3. The ledger (brief phase 2)

### M3.1 Entries are never edited

- Entries (transactions and transfers) gain `status: 'active' | 'cancelled'`, `cancelledAt`, `cancelledBy`, and `replacesId` on the entry that replaces another.
- Editing an entry cancels it and records a new one with `replacesId`, in one transaction that also moves the wallet figures. `updateTransactionWithAggregation` and `updateTransferWithAggregation` become cancel and create.
- Deleting an entry cancels it. Undo import cancels the batch.
- Every reader ignores cancelled entries. One filter, `active(entries)`, used everywhere; queries add `where('status', '==', 'active')` where an index allows, with the indexes added to `firestore.indexes.json`.
- The entry page shows a cancelled entry greyed, with "Replaced by" or "Cancelled on" and who did it.
- Migration `02-entry-status.ts`: set `status: 'active'` on every entry.

### M3.2 Checkpoints and closed months (D2)

- `accounts/{id}/months/{yyyy-mm}`: `closingBalance`, `entryCount`, `madeAt`, `kind: 'checkpoint'`. Written when a month is first opened in the app, for the month before, if missing.
- `months/{yyyy-mm}` at `users/{uid}`: `status: 'open' | 'closed'`, `closedAt`, `closedBy`, and, once closed, the fixed figures: each wallet's closing balance, the month plan's lines with actuals, each register's figures, each source's figures.
- Close a month: a review screen (Budget, "Close December") showing the balance audit for that month. Closing is refused while any wallet disagrees. Once closed, nothing in it can be written.
- A late entry dated in a closed month is refused with "December is closed. Record it in January with a note." The form offers today's date with the note filled in.
- Migration `03-checkpoints.ts`: write checkpoints for every past month; close each past month whose audit agrees and list the ones that do not.

### M3.3 Rules

- `transactions`, `transfers`: create with `status == 'active'`, `amount > 0`, a real wallet (not the Unjustified wallet after M6), and a `month` whose `months/{month}` is not closed. Update only from `active` to `cancelled`, changing only `status`, `cancelledAt`, `cancelledBy`. No delete.
- `accounts/{id}.currentBalance` can change only in a batch that creates or cancels an entry on that wallet (`existsAfter` and `getAfter` on the entry id passed in the account update as `lastEntryId`).
- `months/{month}`: create and close by the owner; once `status == 'closed'`, no write.

Done when: no code path edits or deletes an entry, past months are closed, and the audit agrees.

---

## 6. Group M4. Registers (brief phase 3)

### M4.1 One link

- Entries gain `link: { kind: 'debt' | 'investment' | 'goal', id } | null`. It replaces `linkedDebtId`, `isDebtRepayment`, `linkedInvestmentId`, `investmentPart`, `goalId` and `debtId`. The part (put in, return, repayment, lent, borrowed) is worked out from the entry's direction and the register's kind.
- A linked entry is in the record's currency (brief rule 8); the form says "Move it to a <currency> wallet first" otherwise.
- Migration `04-single-link.ts`.

### M4.2 Debts as registers

- A debt keeps its details: name, counterparty, direction, currency, amount, start date, interest terms, planned repayments. Its balance, repaid total and interest split are worked out from linked entries with `debt/interest.ts` when the page opens, and stored only at month close.
- "Record only" means no starting entry. "Received into a wallet" means an income entry linked to the debt.
- Remove the wallet effect switch, excluded entries, the activity log and the managed "Debt repayments" basket. A debt's planned repayments become plan lines in the month plan (M5).
- Migration `05-debts-to-registers.ts`: link each debt's borrowing income and repayment expenses; check each worked-out balance against the stored one and list differences.

### M4.3 Goals (D5, D6)

- Goal: name, target, target date, wallet. Saving into another wallet is a transfer linked to the goal; saving inside the same wallet is an **earmark**: `earmarks/{id}` with `walletId`, `goalId`, `amount` (positive holds, negative releases), `date`, `status`, append-only like entries.
- Held for a goal = linked transfers in + earmarks − linked transfers out − linked spending. A wallet reads "600,000, of which 450,000 held for goals". Free balance may go below 0 only through spending; then Dredda flags it (brief rule 11).
- Migration `06-goals.ts`: savings goals, Savings baskets, set aside targets and `lockedAmount` become goals with earmarks or linked transfers.

### M4.4 Investments

- Already linked entries. Move them onto `link` (done in M4.1) and add the dated current value as an estimate on the record, never counted in a wallet.

---

## 7. Group M5. Plans (brief phase 4)

### M5.1 Stored month plans

- `monthPlans/{yyyy-mm}` with `lines/{itemId}__{yyyy-mm}` (D10): kind (payment, allowance, set aside, income), amount, due date, basket, `funding: [{ source, amount | null }]`, and for income lines the expected amount, date and wallet. Created when the month is first opened, from the templates that apply, only where missing.
- Edits: "This month" changes the line; "From now on" changes the template and the open month's line (D9). Every change to a line after creation is recorded with a reason in `monthPlans/{month}/changes/{id}`.
- `monthBudget.ts` and `monthTotals.ts` read stored lines for past and open months, and keep deriving from templates only for months not yet opened (Forecast).
- Funding: the line's `funding` replaces `fundingOverrides`, `changesFrom[].funding`, the item and basket `fundingLineId` and `storedFundingIn`'s fallbacks. Carried-over sources (M2.3) can be named in `funding`.
- Migration `07-month-plans.ts`: store a plan for every month already used, from today's derived figures, then mark past months closed if M3 left them open.

### M5.2 One coverage rule

- `coverageOf` in `src/core/shared/budget/coverage.ts` is the only rule. Replace `affordabilityWalk`, `readyPlan`, `coverOf`, `mustCoverage` and `coveredByPartial` with calls to it (or thin views over its result). Unaccounted money is never treated as unlimited.
- Payments and Ready to pay are views worked out when the screen opens. Confirming a payment records a normal expense linked to the line. Remove `paymentQueue`, `BudgetRunner` and item automation.

### M5.3 Overspend per line

- An item over plan is shown over plan even when its basket has room. Moving plan (a leftover to another line, a cover for an overspend) is a recorded plan change with a reason; it moves plan, never money.

### M5.4 Source in the ledger

- Rename `fundingLineId` to `source: { kind: 'income' | 'loan', id } | null` and `fundingSource` to `sourceHow`. An income source's id is its month plan line id. Old entries without the field get a source once, from their item's link at the time.
- Each source's figures are stored when a month closes.
- Migration `08-sources.ts`.

---

## 8. Group M6. Unexplained money (brief phase 5)

- A reconciliation gap becomes an **adjustment** entry on the wallet itself, in the category "Unexplained", with `adjustment: true`. Adjustments are left out of income and spending (D8) and shown in their own report.
- Explaining money records the real entry, cancels the adjustment and records a new adjustment for what is still unexplained (D7), in one transaction.
- Migration `09-unexplained.ts`: turn each past gap into an adjustment on its wallet, then retire the Unjustified wallet.

---

## 9. Group M7. Remove (brief phase 6)

Delete, once nothing reads them (check with a search for each name):

- `stats/home`, `statsMonthly`, `statsBudgetProgress` documents and their refs and types.
- `paymentQueue`, `BudgetRunner`, item `automation` and triggers.
- The Unjustified wallet, `balanceAdjustments`, `unaccountedBalance.ts`.
- `lockedAmount` and frozen savings entries.
- `debt/walletEffect.ts`, `debt/walletEffectRun.ts`, excluded entries, the debt activity log, the managed Debt repayments basket, `plannedDebt.ts` and `debtSchedule.ts` where M4 replaced them.
- `plannedPayments`, `budgetRules`, `budgetPlans`, the item `payments` list, `expenseId`, `transferId`, `completed`, basket totals, `feeSchedule`, `signedAmount`.
- `monthOverrides`, `scheduleOverrides`, `excludedMonths`, `closedFor`, `changesFrom` on past months, `fundingOverrides`.
- `BUDGETS_V2_START` and the guessing rule it gates.
- The rules for collections Dredda never uses: `tasks`, `projects`, `areas`, `calendarEvents`, `weekPriorities`.
- The tests that only cover removed code (`budgetFlow`, `debtWalletEffect`, `occurrences` and the like). Never delete a test for code that stays.

A migration `10-cleanup.ts` deletes the stored documents and fields, after a dry run that prints the counts.

---

## 10. Done when

- Every part's tests pass, with `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.
- The balance audit agrees on every wallet of the test-drive account after each group.
- No code edits or deletes an entry; the rules refuse it.
- An expense can say what it was paid from, and each income shows planned against spent and what is left, with leftovers carried over.
- `docs/PORTING.md` has a section per part, and each migration has recorded itself.
- No em dashes anywhere.
