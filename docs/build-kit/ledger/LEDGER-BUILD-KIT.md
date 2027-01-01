# Dredda build kit: the new database

Written 1 January 2027 for Claude Code, against `main` at `5bacb2d`. This kit replaces Dredda's database with the ledger, then moves every record into it. `PROMPT.md` beside this file is the message that hands over one group at a time.

It replaces `docs/build-kit/MONEY-BUILD-KIT.md` (21 December 2026). Section 12 says where each part of that kit went.

| File | What it is |
|---|---|
| `LEDGER-BUILD-KIT.md` | This guide |
| `PROMPT.md` | The message for each group |
| `schema.ts` | The shape of every record, as TypeScript. The source of truth for field names |
| `field-map.csv` | All 541 fields of today's database, and where each one goes |
| `cases.csv` | 90 situations that break simple versions, and how the design handles each |
| `trial/` | A small working model in Python. Its 41 cases pass. It is an example of the sums, not code to copy |

---

## 1. What we are building

Today a payment can live in five places that disagree: a transaction, a transfer, a repayment, a basket item's list of payments, and a stored total. Most bugs in the issues list come from that. The new database has one record for anything that happened to money, one for anything money is for, and works everything else out.

| Record | What it is |
|---|---|
| **Ledger** | One set of money and the people who can use it. Every money record sits inside one |
| **Wallet** | Where money really is |
| **Entry** | Anything that happened to money: in, out, moved, set aside, paid outside Dredda, or found by a balance check |
| **Basket** | Anything money is for, or comes from: spending, income, savings, debt, investment, transfer. A basket can sit inside another, one level deep |
| **Item** | One thing expected in a basket: a bill, a salary, a repayment, a return |
| **Change** | What is different this time: skipped, moved, another amount, missed |
| **Category, check, month, rates, history** | The small ones |

### Nine rules that hold it together

Break none of these. If a part seems to need it, stop and say so.

1. **An entry has two links, both to items.** `forItemId` is what the money is for. `sourceItemId` is where it came from. Paying school fees with a loan needs both.
2. **Entries link to items, never to baskets.** The item says which basket. Every basket therefore starts with at least one item.
3. **Each link keeps the periods it answers** (`forPeriods`, `sourcePeriods`), chosen when the entry is saved, never guessed later.
4. **Paid, left, owed, saved and recovered are never stored.** They are worked out from entries. The only stored sums are a wallet's `balance` and a closed month.
5. **A wallet's balance changes only in the same Firestore transaction as an entry.**
6. **IDs never change.** Editing keeps the ID, raises `version` and writes the old values to `history`.
7. **Nothing that has links is removed.** Deleting sets `status: 'deleted'` or `visibility: 'deleted'`. An item, basket or wallet nothing links to may be removed for good.
8. **The basket's type decides what counts as income and spending**, not a flag on the entry.
9. **Plans never move money.** Changes alter what is expected. Only entries touch wallets.

---

## 2. How to work

1. Read `CLAUDE.md`, `docs/ARCHITECTURE.md`, this kit and `schema.ts`. For a field you are about to use or drop, read its row in `field-map.csv`.
2. Build one group at a time, L0 to L10, and its parts in order. Stop at each **Stop** line and wait for James.
3. Work on the branch `build/ledger`, made from `main`. Commit after each part with a plain message, such as `L1.3: periods and due days`. Do not merge into `main` before L8.
4. After each part: `npm run typecheck`, `npm run lint`, `npm test`. After each group also `npm run build`, and `npm run test:rules` from L2 on.
5. Urgent fixes still go to `main`, then `main` is merged into `build/ledger`. No new money features on `main` while this is being built.
6. Add a short section per group to `docs/PORTING.md`: what was built and anything you decided.
7. Every decision this kit needs is in section 3. Decide small things yourself and write them down. Ask only when the answer changes stored data or money figures and the kit does not cover it.
8. Standing rules: UK English, plain words, no em dashes anywhere, tokens rather than raw values, Motion for movement, one main heading per page.

### Safety

- **This repository is public.** Real figures, names of people, backups and answers never go into it: not in code, tests, fixtures, commit messages or docs. They live in `Audit/private/`, which git ignores. Before every commit, check `git status` for anything from there.
- **Never write to the live database** (`dredda-2bcb5`) from a script. Use the emulator. The only live writes are the ones a signed-in person makes through the app.
- **Never delete an old record.** The old collections stay as they are until James says otherwise (L10).
- **Do not deploy rules or the app.** Give James the command and what it will do.

---

## 3. Decisions

### Settled by James

| # | Decision |
|---|---|
| A1 | Transactions, transfers, exchanges, repayments and returns are one object |
| A2 | Income, savings goals, debts and investments are baskets of different types. Debts and investments keep their own pages |
| A3 | Two people can share one set of money, so every record sits in a ledger from the start |
| A4 | The word is **baskets**, in the app and in the code |
| A5 | Money spent bit by bit is never overdue, and money left in it is good news. Spending past a limit is recorded and flagged, never blocked |
| A6 | The kind of each line is the person's choice. Dredda only suggests one |
| A7 | A basket can hold other baskets, of any type |

### Taken by this kit

James has seen these as suggestions and not objected, or they are technical. Build them this way. He may change one before its group starts.

| # | Question | Decision |
|---|---|---|
| B1 | What is the record called? | `Entry` in the code. Screens keep saying Transactions where they do now |
| B2 | Does an emergency paid from an `if_needed` item count as planned? | Yes. It is still marked as an emergency |
| B3 | When does a bit by bit line warn? | At 80% used, when finished, and when over |
| B4 | Can an outer basket have its own limit? | No. It adds up what is inside it, plus its own items |
| B5 | Is unexplained money spending? | No. It has its own total until it is explained or accepted |
| B6 | When is Pay yourself back offered? | For unplanned or overspent amounts of 5 000 or more (in the home currency), a setting. Smaller ones together at month end |
| B7 | What happens to a shared ledger when two people separate? | One keeps it and the other takes a full copy |
| B8 | Edits | In place, with history. Not cancel and replace, which would change the ID other records link to |
| B9 | Month plans | Not copied each month. Items with dated amounts, plus changes, plus fixed figures once a month is closed |
| B10 | Spending below 0 in a wallet | Allow it, as today, and warn |
| B11 | Repaying more than is owed | Ask: is the extra interest, or a mistake? Interest goes in `interest` |
| B12 | Old short codes (refs) | Dropped. They stay in the backup |
| B13 | Entries with no connection | As today: the save fails with a message, and the form keeps what was typed |

---

## 4. The design in detail

`schema.ts` has every field. This section has what types cannot say.

### 4.1 Where records live

```
ledgers/{ledgerId}
  wallets/{id}   entries/{id}   baskets/{id}   items/{id}   changes/{id}
  categories/{id}   checks/{id}   months/{yyyy-mm}   rates/{yyyy-mm-dd}   history/{id}

users/{uid}            email, name, username, phone, avatar, active, ledgerId, dates
  private/pin   settings/app   settings/listViews   notifications/{id}   checkIns/{id}   featureRequests/{id}

emailCodes/{uid}   inviteCodes/{code}
```

- Items are a flat collection, not under their basket, so an item can move and keep its ID.
- `users/{uid}.ledgerId` is the ledger that opens. **Having it is what says an account has moved.**
- Someone's ledgers: query `ledgers` where `memberIds` contains their uid.
- A notification carries `ledgerId`, because one person can be in several.

### 4.2 Entries

| Type | From wallet | To wallet | What it does to wallets |
|---|---|---|---|
| `in` | none | yes | adds `amount` |
| `out` | yes | none | takes `amount + fee` |
| `transfer` | yes | another one | takes `amount + fee`, adds `toAmount ?? amount` |
| `set_aside` | yes | the same one | nothing. Changes what is free |
| `off_book` | none | none | nothing. Needs at least one link |
| `adjustment` | one or the other | | adds or takes `amount` |

Refuse, with a plain message:

- an amount of 0 or less, or a shape not in this table;
- a transfer to the same wallet;
- two currencies with no `toAmount`;
- a fee with no `fromWalletId`;
- a link to an item that does not exist or is deleted;
- money in linked to a spending item unless `refund` is true;
- a day in a closed month;
- an edit whose `version` is not the stored one ("Someone else changed this. Look again.").

**Examples**

| What happened | Type | Source | For |
|---|---|---|---|
| Airtime, not planned | `out` | none | none. No link is what makes it unplanned |
| Electricity, paid from salary | `out` | Salary | Electricity |
| Salary of 24 December, for January | `in` | Salary, `['2027-01']` | none. `month` is `2027-01` |
| Save for the roof, same wallet | `set_aside` | Salary | Roof fund |
| Pay the roofer from the fund | `out` | Roof fund | Roofer's bill |
| A loan arrives | `in` | the loan's money in | none |
| Repay it | `out` | Salary | the loan's repayment |
| Repay it with cash Dredda never saw | `off_book` | none | the loan's repayment |
| A return covering two days | `in` | returns, two days | none |
| A shop refund | `in`, `refund` | none | the item it was bought for |

### 4.3 Which items a basket can hold

| Basket | Item directions |
|---|---|
| spending | `out` |
| income | `in` |
| savings | `hold`, and `out` for spending planned from it |
| debt | `in` and `out`. For one you owe: money in is the loan, money out is repayments. For one owed to you, the other way round |
| debt to yourself | `in` (what was added) and `hold` (what is put back) |
| investment | `out` (money put in) and `in` (returns) |
| transfer | `move` |

Changing a basket's type is refused when an item does not fit.

**A basket inside a basket** (`insideId`): refuse if the outer one is itself inside another, if the inner one already holds baskets, or if it points at itself. The outer figures are the sum of the inner ones and its own items. When types differ, show spent, saved and owed apart, never as one sum. Every overall total reads baskets once, so nothing is counted twice. Removing the outer basket clears `insideId` on the inner ones.

### 4.4 How each line behaves

`behaviour` decides lateness, reminders, the payments calendar and the words on the line. Nothing else may decide them.

| Behaviour | Examples | Late | In the calendar | What it says |
|---|---|---|---|---|
| `at_once` | rent, internet, a salary, a repayment, a return | after its due day, if not fully paid | yes | "Due 5 January, 150 000" |
| `in_parts` | school fees, a deposit | after its last day, if some is left | on its last day, with what is left | "60 000 of 90 000 paid" |
| `bit_by_bit` | commute, pocket money, airtime, freelance income | never | no | "8 000 left. About 800 a day for 10 working days" |
| `if_needed` | hospital, car repair | never | no | "30 000 ready. Not needed so far" |

- The daily figure is what is left divided by the spending days left, today included. With `spendDays: 'any'`, or no spending days left, show only what is left.
- Only the part of an entry above the plan is over. With 9 000 of 10 000 spent, 2 500 more is 1 500 over.
- Savings items are never late. They say "behind the plan".
- Income that adds up (`bit_by_bit`, direction `in`) is never late. At month end it says how far off it was.
- `trial/line_state.py` has the sums.

### 4.5 Due days and periods

One function, `duesOf(item, basket, changes, entries, until)`, gives every due day: `{ period, due, plan, paid, state }`. Everything that shows a due day calls it.

- **The period's name.** Items that repeat monthly or less often: the month. More often, twice a month included: the day it was first due. One-time items have no periods, and every entry linked to them counts, whenever it was made.
- **A moved due day keeps its first name.** December's bill moved to 3 January is still `2026-12`.
- **Choosing the period when saving:** the one the person opened it from; otherwise the due day on the entry's own day; otherwise the nearest one not fully paid, within no days for daily items, 3 for weekdays, 6 for weekly, 13 for every two weeks, 14 for twice a month; for monthly and longer, the entry's `month` when the line is due in it, and if not, the nearest due day within 45 days for quarterly and 180 for yearly. Otherwise none, which makes it an extra payment.
- **One entry, several periods:** fill each up to its plan in order. Anything over goes on the last.
- Day 31 means the last day of a shorter month. The trial model stops at 28, so do not copy that.
- A schedule changed in the middle of a month leaves that month with one due day, not none or two.
- An entry whose period matches no due day still counts for the item, and is listed for the person to check.

### 4.6 Sums

All pure, all in `src/core/ledger/`.

| Figure | How |
|---|---|
| Wallet balance | the table in 4.2, over its active entries |
| Held for a goal, per wallet | entries **for** its items that reach the wallet, less entries **from** its items that leave it, fees included |
| Free money in a wallet | balance, less what its goals (and Pay yourself back) hold there, less shares claimed. Below 0 is allowed, and Dredda asks which goal it came from |
| Left on a debt you owe | money in from it (off book included) + interest owed - everything paid on it |
| Left on money owed to you | the same, the other way round |
| Recovered | returns divided by money put in, before Dredda included |
| Used from a source | entries with that source that leave a wallet, fees included |
| Income in a month | `in` entries that are not refunds, with no source or a source in an income or investment basket, **plus** the interest in what others repay you |
| Spending in a month | `out` entries that are unplanned, or for spending or savings baskets, **plus** interest on repayments, **plus** every fee, **less** refunds |
| Unplanned | `out` entries with no `forItemId` |

"In a month" means the entry's `month`. Loans, principal, money lent, money put into an investment, `set_aside`, `adjustment` and the off book entries for a start or a write-off are never income or spending. An off book entry for a spending item is spending: the lender paid the shop.

**Spending will look lower than it does now.** Today a repayment or money lent counts as spending. That is right and expected. L3's report shows both figures.

### 4.7 Balance checks

1. A check saves what each wallet held and what Dredda said. It never changes.
2. Each wallet that differs gets one `adjustment`, reason `unexplained`, with the `checkId`. The wallet now shows the counted amount.
3. To explain some of it: record the real entry on the day it happened, with `explainsIds`. In the same transaction the unexplained entry goes down by that amount, or is deleted at 0. **The wallet's balance does not move.**
4. One entry can explain two gaps: a forgotten transfer explains money missing in one wallet and extra in another.
5. An entry dated on or before a wallet's last check, while that check has unexplained money, must ask: does this explain it? Without the question the money is taken out twice.
6. Accepting changes the reason to `accepted`. It stays in the history and is no longer asked about.

The hidden Unaccounted wallet goes.

### 4.8 Reading it on the phone

One provider, `LedgerProvider`, holds the open ledger for the whole app, in place of the listeners each hook opens today.

- Wallets, baskets, items, changes, categories and months: one listener each.
- Entries: read from the phone's cache first, then listen only for entries whose `updatedAt` is after the newest one cached, less 10 minutes. This works because entries are never removed.
- At start, compare `getCountFromServer(entries)` with the number cached. If they differ, or the cache is empty, load them all.
- Firebase's free plan allows a limited number of reads a day **for all accounts together**, so never open a second listener on entries.

### 4.9 Saving

Every write goes through `src/core/ledger/store/`. No other folder may import Firestore's write functions for ledger records. Add an ESLint rule for it.

| Function | What it does in one transaction |
|---|---|
| `recordEntries(entries[])` | creates them, moves each wallet, and lowers any unexplained entries they explain. Used for one entry or a group |
| `editEntry(id, version, patch)` | history, new values, `version + 1`, and takes the old effect off the wallets and puts the new one on |
| `deleteEntries(ids[])`, `restoreEntries(ids[])` | the status, and the wallets. A group goes together |
| `saveBasket`, `saveItem`, `setChange`, `undoChange`, `saveWallet`, `saveCategory` | the record, and history when it existed |
| `recordCheck` | the check and its adjustments |
| `closeMonth` | the fixed figures. Refused while a wallet's balance does not equal its entries |

`recordEntries` with an ID that already exists does nothing, so a save sent twice counts once.

### 4.10 Rules

A starting point, not yet tested. Write emulator tests with two accounts before trusting it.

```
match /ledgers/{lid} {
  function me() { return request.auth.uid; }
  function active() {
    return request.auth != null && get(/databases/$(database)/documents/users/$(me())).data.get('active', true) == true;
  }
  function ledger() { return get(/databases/$(database)/documents/ledgers/$(lid)).data; }
  function member() { return active() && me() in ledger().memberIds; }
  function editor() { return member() && ledger().members[me()].role in ['owner', 'editor']; }
  function moving() { return ledger().status == 'moving' && ledger().createdBy == me(); }

  allow read: if active() && me() in resource.data.memberIds;
  allow create: if active() && request.resource.data.memberIds == [me()]
    && request.resource.data.members[me()].role == 'owner' && request.resource.data.createdBy == me();
  // Update: owners only. 'active' never goes back to 'moving'. One owner must always remain.

  match /entries/{id} {
    allow read: if member();
    allow create: if editor() && goodShape(request.resource.data)
      && request.resource.data.version == 1 && request.resource.data.createdBy == me();
    allow update: if editor() && goodShape(request.resource.data)
      && request.resource.data.version == resource.data.version + 1
      && request.resource.data.updatedBy == me()
      && request.resource.data.createdBy == resource.data.createdBy;
    allow delete: if moving() && resource.data.batchId == ledger().batchId; // a move that stopped half way
  }

  match /wallets/{id} {
    allow read: if member();
    function cameWithEntry() {
      return id in getAfter(/databases/$(database)/documents/ledgers/$(lid)/entries/$(request.resource.data.lastEntryId)).data.walletIds;
    }
    allow create: if editor() && (moving() || request.resource.data.balance == 0 || cameWithEntry());
    allow update: if editor() && (moving() || request.resource.data.balance == resource.data.balance || cameWithEntry());
    allow delete: if false;
  }

  match /history/{id} { allow read: if member(); allow create: if editor() && request.resource.data.by == me(); allow update, delete: if false; }
  match /checks/{id}  { allow read: if member(); allow create: if editor(); allow update, delete: if false; }
}
```

- While a ledger is `moving`, its owner may also delete the wallets, baskets, items and other records in it, so a move that stopped half way can start again.
- `goodShape` is the table in 4.2, and refuses a `month` or day in a closed month.
- The rules check that an entry came with the balance, **not that the sum is right**. That is why the app compares each balance with its entries when the ledger opens, and says so if one differs. Never correct it silently.
- A new wallet with money in it is saved in the same transaction as its `opening` entry. Otherwise it starts at 0.
- During the change-over a user record may still have `archived` and no `active`. Accept both until L10.

---

## 5. Group L0. Get ready

1. **L0.1** Create `build/ledger`. Move this folder to `docs/build-kit/ledger/` if it is not there. In `CLAUDE.md`, point "Build next" at this kit and mark the old kit as replaced. In `docs/ARCHITECTURE.md`, add `src/core/ledger/` and say the rest of `src/core/` is on its way out.
2. **L0.2** Check that `/Audit/` is in `.gitignore`. Check that `Audit/private/` holds the backup zip, `answers.json` (the answers in the shape of `MoveAnswers`) and `expected.json`. If one is missing, ask James for it. Do not recreate it.
3. **L0.3** Write down the starting point: how many tests pass (757 on 1 January 2027), and the commands' results.

**Done when** the branch is green and nothing private can be committed.

## 6. Group L1. The sums

Pure TypeScript in `src/core/ledger/`, with no Firestore and no React. Nothing in the app uses it yet.

1. **L1.1 Types.** Copy `schema.ts` to `types.ts`. Add `make.ts`: functions that fill every field, so no record is saved half empty.
2. **L1.2 Entries.** `effect(entry)` on each wallet, `checkEntry(entry, ledger)` with the refusals in 4.2, rounding to 2 decimals for every currency, because some franc wallets hold centimes.
3. **L1.3 Periods.** `duesOf`, `choosePeriods` (4.5). Reuse the date sums in `src/core/viewmodels/recurrence.ts` where they fit.
4. **L1.4 Figures.** Everything in 4.6. Interest keeps using `src/core/shared/debt/interest.ts`.
5. **L1.5 Behaviour.** `lineState(item, period, today)` (4.4).
6. **L1.6 Groups of baskets.** `basketFigures(basket)`, including baskets inside it (4.3).

**Tests.** Port all 41 cases in `trial/cases.py` and the checks in the other trial files to `test/ledger*.test.ts`, one test per case with the same name. Then add: a day 31 item in February; an item following its basket's schedule after a change; an outer basket with a debt and a spending basket inside; an amount with centimes added 1 000 times.

**Done when** every case passes and no file in `src/core/ledger/` imports Firestore.

## 7. Group L2. Saving and reading

1. **L2.1 Store.** `src/core/ledger/store/`: references, the functions in 4.9, the ESLint rule.
2. **L2.2 Rules and indexes.** 4.10 in `firestore.rules`, beside the old rules, which stay as they are. Indexes for `entries`: `walletIds` + `day`, `month` + `day`, `updatedAt`.
3. **L2.3 Provider.** `LedgerProvider` and `useLedgerData()` (4.8).
4. **L2.4 Tests on the emulator.** Two people save on one wallet at once and both count. Two people edit one entry and the second is refused. The same save sent twice counts once. A stranger reads nothing. A viewer writes nothing. A balance changed with no entry is refused. A group is saved whole or not at all. An edit from one wallet to another puts both right.

**Done when** the rules tests pass and a ledger can be made, used and read back on the emulator.

## 8. Group L3. The conversion

One pure function, used by the script, the live move and every later import:

```ts
convert(old: OldRecords, answers: MoveAnswers): { ledger: LedgerRecords; questions: Question[]; report: MoveReport }
```

It lives in `src/core/ledger/move/`. `OldRecords` is the package `dredaTransfer/package.ts` already reads from a zip. IDs are kept everywhere. New records get IDs made from old ones (`open:<walletId>`), so running it twice gives the same result.

### Rules, in this order

1. **Wallets.** Each account except `unjustified`. `startingBalance` becomes an `opening` adjustment. `balance` is set from the sums at the end, never copied.
2. **Baskets.** Each goal except `debt-repayments`, each debt, each investment, each savings goal not joined to a basket. An investment goal that plans other investments becomes the outer basket, and those get `insideId`.
3. **Items.** Each line item, in its basket. A line for an investment or an expected loan moves into that basket. Income lines join the item with the same ID; with no such item they become items in one income basket named "Other income". A basket left with no items gets one, named after it.
4. **Kinds.** `allowance` and income that trickles become `bit_by_bit`. Names with "emergenc" become `if_needed`. Three or more payments in any one month become `bit_by_bit`. The rest `at_once`. Answers win over all of these, and every suggestion that differs from today is listed.
5. **Transactions.** Direction decides `in` or `out`. Links, in order: the investment, the debt, the basket item, the income line. `fundingLineId` becomes `sourceItemId` on money out. A frozen savings entry becomes `set_aside`. An excluded one comes across with `status: 'deleted'`.
6. **Transfers.** One entry each. Exchanges join the transfer they made. A transfer to or from Unaccounted is not an entry: it explains that wallet's unexplained money.
7. **Repayments** join their transaction. If the amounts differ, list it. A repayment with no transaction is `off_book`.
8. **Loans.** Money received with no debt linked joins the debt with the same name when the amounts are equal. If they differ, ask. If the debt says more than arrived, the gap is `off_book`, `kept_by_lender`. If nothing arrived, the whole amount is `off_book`, `already_owed`.
   - Use `borrowingTransactionId` only when that transaction is money in.
   - Repaid more than borrowed: the extra is `interest` on the last repayment, or its `fee` when the answer is that it was charges.
   - Debts and lines that were deleted while their entries stayed: ask, and rebuild the debt as closed.
9. **Balance checks.** Each becomes a check. Its `adjustments` per wallet become unexplained entries on those wallets. Early checks saved no detail per wallet, so what is left of `balanceAdjustments` becomes one unexplained entry per wallet, dated the day the details start. Money cleared with `unaccountedClears` is `accepted`.
10. **Expenses paid from Unaccounted** need a real wallet, from the answers. That wallet's unexplained money goes down by the same amount.
11. **Investments.** `opening` and returns already in the wallets are `off_book`, `before_dredda`: one for each day, in `sourcePeriods`, so every paid day has its payment. `missed` and `periods` become changes. Days a larger return covers go in `sourcePeriods`.
12. **Changes.** `excludedMonths`, `monthOverrides`, `scheduleOverrides`, `closedFor`, `closedMonths`, allocations and overspend explanations, as `field-map.csv` says. `changesFrom` becomes dated `amounts`, `repeat` and `behaviour`, not changes.
13. **Periods.** For an old payment with none saved, use the due day today's code gives it. Then run `duesOf` and list every payment that matches no due day.
14. **Everything else** as `field-map.csv` says.

The answers file is a `MoveAnswers` (`src/core/ledger/move/records.ts`). `move-answers.json`, from the earlier trial, is the same answers in an older shape: the script does not take it.

`Item.paidBy` is dated, like `amounts`: a line can be paid by one income until November and another from December.

Anything that cannot be placed goes in `questions`, never dropped and never guessed in silence. A question has a suggested answer, except where a wrong guess would change a balance or what someone owes.

### Parts

1. **L3.1** The conversion, with a made-up fixture that has one of every situation above, and the golden package in `test/fixtures/dreda-transfer-v1/`.
2. **L3.2 The proof.** `prove(old, new)` compares, before and after: every wallet balance; what is left on every debt; money in, out and moved in each month as recorded today; the amount paid on every line; each investment's money in and returns; the number of records, with every old transaction and ordinary transfer accounted for; links that point at nothing; payments that match no due day; and each budget line's plan for each past month. Every difference has a reason or is a failure.
3. **L3.3 The script.** `npm run ledger:try -- <zip> [answers.json]` converts, proves, and writes a report beside the zip. It writes nowhere else.
4. **L3.4** Run it on the backup in `Audit/private/` with the answers there. `expected.json` has what the earlier trial gave. The trial did **not** cover schedules, past due days, budget figures, notifications or settings, so those are new results: look hardest there.

**Done when** every balance and debt matches and every other difference has a reason.

**Stop.** Give James the report: what matched, each difference in one plain line, and the questions. Wait for his answers.

## 9. Groups L4 to L7. The app on the new database

Screens read view models from `src/entities/Money/model/` through the hooks in `src/entities/Money/api/`. Keep those view types wherever they still make sense and change what fills them, so most screens barely change. For each hook: new source, same view, compare both on the same records in a test, then delete the old path.

About 60 files outside `core` and `entities` also import the old money code directly. Point each at the entity instead.

To work with real data: fill the emulator from a backup with `npm run ledger:emulator -- <zip> [answers.json]` and run the app with `NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true`.

### L4. Wallets and entries

- Hooks: `useWallets`, `useWallet`, `useLedger`, `useLedgerEntry`, `useEntryOptions`, `useCategoryChoices`, `useMoneyFrom`, `useHeldReturns`, `useHome`. Writes: `entryWrites`, `walletWrites`, `categoryWrites`, `csvImportWrites`, currency exchanges.
- Screens: Home, Wallets, New entry, Edit entry, Transactions, entry details, Search, Categories, Currency.
- New entry: **Paid from** lists sources that have money left. Unplanned spending asks "What kind was it?": An emergency, Necessary, Could have waited. It can be skipped.
- New entry: money going out of any wallet can have **Charges**, not only a move between wallets. A Mobile Money wallet shows the field without being asked. The charges come out of the wallet with the amount, count as spending, and never count as paying the line or the debt.
- An edit keeps the entry's address. Undo after a delete restores it.
- A second entry with the same day, amount and wallet, saved soon after, asks first.

### L5. Plans

- Hooks: `useBaskets`, `useArchivedBaskets`, `useBudget`, `useIncome`, `usePayments`, `useNotifications`. Writes: `basketWrites`, `budgetWrites`, `incomeWrites`, `paymentWrites`, `joinWrites`, `itemVisibility`, `paymentLinkWrites`.
- Screens: Baskets, one basket, one item, Budget, Income, Payments, Ready to pay, Money to move, Notifications.
- **The kind of each line** (issue 34). The item form asks "How do you spend this?" with the four answers in plain words, and for bit by bit "On which days?". The form never asked before, which is why commutes were called overdue.
- Every "overdue", reminder, calendar dot, bill due and money to move reads `lineState`. Search for other tests of lateness and remove them.
- Inside one basket, show its lines in sections by how often and how they are spent: Monthly, Quarterly, Spent bit by bit, One time. Use the list pattern in `CLAUDE.md`.
- Moving an item to another basket, or an income into an investment, changes `basketId` only. The joining code goes.

### L6. Debts, investments, balance checks

- Hooks: `useDebts`, `useDebtPlanCheck` (goes), `useInvestments`, `useBalanceChecks`. Writes: `debtWrites`, `investmentWrites`, `checkWrites`.
- A debt's plan is its own items, so the managed Debt repayments basket and its copies go. Budget and Payments show those items like any others.
- Unaccounted becomes **Unexplained**, per wallet, with Explain and Accept (4.7).

### L7. Reports, files and new accounts

- Hooks: `useAnalytics`, `useForecast`, `useFinance`. Writes: `forecastWrites`.
- **Full backup** in a new format, `dredda-ledger` v1: every ledger collection **and** the person's profile, settings, saved lists, check-ins and feature requests. The PIN is never in it. It restores into an empty ledger.
- **Import** takes three files: a statement CSV, a `dredda-ledger` backup, and the older zip, which goes through `convert`.
- New accounts get a ledger and default categories from `ensureUserDoc`, and no Unaccounted wallet.
- `npm run seed:demo` and every `sample*.ts` file make ledger records. The `?preview` figures stay the ones in the handover.

**Done when**, for each group: its hooks no longer touch an old collection, its tests pass, and every page in it has been opened on a phone width and a laptop width with the converted backup. At the end of L7, no screen reads an old collection.

**Stop** after each group. Tell James what to open and check.

## 10. Group L8. The move

Each account moves itself, in the app, signed in as its owner. No server key is needed, and the rules protect it as they do everything else.

1. **L8.1 The screen.** When someone signs in with old records and no `ledgerId`, show "We are moving your records" instead of Home. Steps: make a full backup and offer it as a download; convert and show any questions; write; prove; open. An answers file can be loaded for the questions.
2. **L8.2 Writing.** The ledger starts as `moving` with a `batchId`. Batches of at most 400. Read everything back **from the server** and run `prove` on that. Only if it passes, set the ledger to `active` and `users/{uid}.ledgerId`, in one transaction. If it stops half way, the next sign in clears that batch and starts again. Old records are never touched.
3. **L8.3 If the proof fails**, leave the account as it was, show what differs, and offer the report. Do not open the ledger.
4. **L8.4 Rules.** Old money collections become read only for everyone. An old copy of the app left open can then no longer save to the wrong place.
5. **L8.5 Rehearse** on the emulator with the private backup: the whole move, a move stopped half way, a failed proof, a second sign in on another device, and an old tab trying to save.

**Stop.** Give James the rehearsal's report and this list for the day:

1. On the old app, open Dredda online on every device and wait until nothing is waiting to save. Record nothing more.
2. Settings, Export data, Make a full backup. Keep the file somewhere safe.
3. Merge `build/ledger` into `main`. Deploy the rules, then the app.
4. Sign in on one device and let it move. Read the report.
5. Count two or three real wallets against Dredda.
6. Only then open it on the other devices.

**Going back.** Until new entries are recorded, going back means putting the last app version and the old rules back: the old records are untouched. After that, entries made since would need recording again, so check the wallets on the first day.

**Done when** James's account has moved, the proof passed and he says the figures are right.

## 11. Groups L9 and L10

### L9. What the new database makes possible

Design each in `design/Dredda v1.3.figcraft` first and wait for James to agree it. They are separate, so build them in the order he wants.

- **Baskets inside baskets.** Put a basket inside another from its menu. The outer page: this month's plan, spent and left; how much of what is left is already promised to bills; each inner basket; the next bills from all of them; and what it costs a month on average, with quarterly and yearly lines spread out. One row on Budget.
- **Pay yourself back.** Offer, plan, and the basket's page. `trial/pay_yourself_back.py` has the sums. Cuts are suggested from bit by bit lines only. Never late, never in the total owed to others, and no blame in the words.
- **Close a month.** Refused while a balance does not match.
- **Sharing.** Invite by email (one use, 7 days), members, switching ledger, and money between two ledgers as a pair of entries. The other person never sees the private wallet. Test every rule with two accounts.

### L10. Take the old code out

Only when James says so, at least a month after the move.

- Remove what nothing uses: `aggregation.ts`, `bucketBudget.ts`, `unaccountedBalance.ts`, `debtPlanItems.ts`, `debtSchedule.ts`, `walletEffect*.ts`, `monthBudget.ts`, `refs/`, the old `types.ts` and `refs.ts`, and the tests that cover only them. Keep the old types the importer needs.
- Remove the old rules and indexes for collections nobody reads.
- Deleting the old stored records is a separate yes from James, after a fresh backup.

---

## 12. Where the old kit went

| Old part | Now |
|---|---|
| M1.1 Invite codes | Not part of this. Still to build, separately. `inviteCodes` is also used by sharing (L9) |
| M1.2, M1.3, M1.4 Two currencies, fees, debts | 4.2, 4.6, B11 |
| M1.5, M1.6 Months and save time | `day`, `month`, `at` and `createdAt` on entries |
| M1.7, M1.8 Stored totals, copied payments | Gone by design |
| M2 Income tracking | `sourceItemId`, L4 and L5 |
| M3 Entries never edited, closed months | B8 and L9 |
| M4 Registers, earmarks | Basket types and `set_aside` |
| M5 Stored month plans | B9 |
| M6 Unexplained money | 4.7 and L6 |
| M7 Removals | L10 |

## 13. Finished when

- No screen reads or writes an old collection.
- Every wallet's balance equals its entries, on every account that moved.
- All 41 trial cases and every row of `cases.csv` marked "test" has a test.
- A full backup restores into an empty account and proves equal.
- A line spent bit by bit is never called overdue, anywhere.
- Nothing private is in the repository, and there are no em dashes.
