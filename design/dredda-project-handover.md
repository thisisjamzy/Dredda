# Dredda: project handover

Written 16 December 2026, for any designer, developer or AI agent taking over.
Owner: James J Njong. Design file described: `Dredda v1.3.figcraft`, as saved on 19 December 2026, after the brief that closes the gaps with Dreda (debts, analytics, payments calendar, paying several at once, over and under plan, income, unaccounted money and smaller additions), and after the Investments feature was added the same day.

## 1. Start here

**What Dredda is.** A personal finance app that is planned to become a fully digital, mobile-first bank. Stage 1 is an expense tracker where people enter their own money by hand. Real bank accounts come later. The first market appears to be Cameroon: all amounts are in FCFA.

**Where it stands.** Every page is designed for mobile, tablet and desktop: login, home, wallets, transactions, debts, investments, forecast, analytics, baskets, budget, payments calendar, forms and settings, plus the landing page. No code has been written.

**What to do next.** James reviews the pages added on 19 December 2026, then the build guide is written. Section 8 has the full list.

**Five rules that matter most**

1. Work only in `Dredda v1.3.figcraft`. Never create a new version. Save once, at the end of a task.
2. Before you start, check whether James has edited the file. Keep his edits, even where they differ from this document.
3. Keep every element free to move: no auto layout, locks or constraints. Group related pieces only.
4. Do not turn every section into a card. One main heading per page.
5. Never use em dashes. Write in UK English, in plain words.

**If sources disagree**, trust them in this order: James's latest message, the design file, this document, the brand guidelines.

## 2. Where everything is

All paths are inside `design/` in the Dredda repo (`/Users/njongjames/Documents/Projects/Dredda/design/` on James's Mac). Everything moved here from the Figcraft design folder on 19 December 2026, when design finished and building began.

| Item | What it is |
|---|---|
| `Dredda v1.3.figcraft` | The only design file. 14 pages, about 140,000 layers |
| `Dredda brand guidelines.pdf` | Export of the brand book, 15 December 2026 |
| `Dredda brand shapes.svg` | The half-coin pictures as vectors |
| `IMages/` | Photos (note the capital I and M). `IMages/login/` has the crops used on the login screens |
| `Design Inspo/` | James's references, with folders for forms, logins and wallets. Look here before designing anything |
| `dredda-project-handover.md` | This document |

Elsewhere:

| Item | Where |
|---|---|
| Live brand book, 29 boards | https://claude.ai/artifact/S9TowzzWXXXdCuoq1Ma2qP (private to James) |
| Logo exploration | https://claude.ai/artifact/GSWVcABXfdNKtY3nXYXbG6 (private to James) |
| Design chat: login to budget | https://claude.ai/chat/4194051d-cc94-4db9-b0ff-591614aca65c |
| Brand chat: logo, pattern, messaging | https://claude.ai/chat/9a358b5e-45e8-423a-94d4-29e11d3ca469 |
| The older app, Dreda | `Documents/Projects/Dreda`. Its build kit, PRDs, Firestore rules and money logic are copied into `reference/dreda/` in this repo. Useful for its money features only |

**Dredda is not Dreda.** Dreda, with one d in the middle, is James's older planner with time management. Dredda is the finance app only. Do not carry time management features over.

## 3. Product rules

These are James's decisions. Do not reverse them without asking.

### Signing in and the PIN (20 December 2026)
- Sign up (21 December 2026): Create account, then a 5-digit code sent by email (Confirm email: five boxes, Send a new code after 45 seconds, Change email; Wrong code and Code expired states), then Pick your avatar (12 illustrated avatars, the same set as Profile), then Create PIN, Confirm PIN, Home. The code works for 10 minutes.
- Signing in on a phone or computer for the first time ends with setting a 5-digit PIN for that device: Sign in, Set a PIN for this device, Enter it once more, PIN set, then Home. Forgot PIN asks for the password and then sets a new PIN the same way.
- First sign up continues from Confirm PIN to the walkthrough (Login section 8), not straight to Home.
- Coming back always asks for the PIN: on opening Dredda (Splash, then Enter PIN), and when Dredda has been in the background for 5 minutes (Locked after time away). The time is a setting. 5 wrong tries lead to Too many tries and a fresh sign in with the password.

### Money and wallets
- Money must come from somewhere. There is no "add money", only a new expense, income, savings entry or transfer.
- Users can edit information, but not the figures Dredda calculates, such as a wallet's balance.
- Wallet types: current account, mobile money, cash, savings account, prepaid card. People can hold several of the same type.
- There is no main wallet. The total is called **Account balance**.
- Every wallet has a long wallet number, which will become the account number later.
- **Blocking** a wallet turns its money into savings. It cannot be spent. It can be moved to a spending wallet, or unblocked for an expense.
- Wallet details show what is in it, what is spendable, what should be there for upcoming payments, cash flow (week, month, quarter, year, all time) and average unplanned spending per month.
- Deleting a wallet is only possible from Edit, with a warning about what happens to its records.
- New wallets have a name, an automatic but editable abbreviation for charts, a type, a starting amount and a use. No minimum balance.

### Transactions
- Every transaction has a date and a time, set to now but changeable.
- Entry happens on one page (19 December 2026). On mobile a banner sums up the entry and opens a panel to change the type and details; the amount sits in the centre over a number pad. On web and tablet (20 December 2026) nothing is hidden: the type tiles, the amount and every detail are on show, with a live **Preview** that shows the finished entry and **What changes** (wallet balances before and after, the basket or budget line, money to move, overdue). Web puts the preview in a column on the right; tablet puts the form and the number pad above and the preview below. **The custom number pad is for mobile and tablet only (confirmed 21 December 2026).** Web types the amount with the keyboard; a pad there makes typing harder. Changing a field opens a picker anchored to it, and the preview marks what changed in pale red.
- For an expense: choose basket, item and wallet. The category fills in from the item. If it was not planned, the user picks a category instead.
- Templates hold repeating transactions.
- A transfer can have a charge, recorded as its cost. Wallets shown in a transfer carry no balance and no "From" or "To" tags.
- **Recording the kind:** on web and tablet a "Was it planned?" (or "Did you expect it?") cell replaces the self-filled Category cell in New entry; choosing Not planned shows "This was an emergency". On mobile the same choice sits in the details panel. Forms section 16 has the screens and a "Where the kinds show" frame for rows, the Kind filter, Budget and Analytics.
- **Kinds of entry (21 December 2026, James):** an expense is Planned or Unplanned. Urgent spending is unplanned with an asterisk ("This was an emergency"), so people can see how much of their unplanned money went on emergencies and plan for it. It has no budget line of its own. Income is Expected or Unexpected. People choose this when they record the entry.
- **Transaction rows (21 December 2026, after James's Dreda screenshot):** on the left an icon circle, the item, a second line (the description, or the category) and the wallet in brand red (a transfer reads "MTN Mobile Money → Everyday"). On the right the amount with its sign (-6 500, +45 000; transfers have none), the date and time (or just the time under a day heading), and a grey basket chip; unplanned spending gets a pale red "Not planned" chip instead. On the Transactions page the page is off-white (#F7F7F5) and each day's rows sit together in one white rounded card with thin lines between them. Desktop tables keep their columns, with the wallet in red and signed amounts.
- On mobile, only the colour of the arrow circle shows planned or unplanned. Web writes it out.

- **New basket item from an entry (21 December 2026):** Add to a basket, then New basket item: pick a basket of the same kind, check the item filled in from the entry, then "Add item and the entry". A message confirms it and the entry counts as planned. Dead ends: already in a basket, entry deleted, no basket of that kind. Transactions section 9.
- **Filter groups (21 December 2026):** "Add a filter group" adds a box of filters joined by "or"; filters outside it are joined by "and". Each joining word is a small menu. The bar shows the whole rule as one chip. Transactions section 10.
- **Editing a transaction (21 December 2026):** Edit on the transaction details opens a side window from the right on web and tablet, with the form on the left (type, amount with the note, details; tablet adds the number pad) and a **Preview** column beside it: the row as it will look in the list, "Your changes" (old to new, such as 6 500 to 8 000) and "What it does" (wallets, the basket, money to move). Changed fields get a red outline and a "Was ..." chip, and changed rows in the preview turn pale red. Save changes stays grey until something changes. The preview can be hidden with its sidebar button. On mobile the window is full screen with Edit and Preview tabs.

### Baskets
- **Baskets and Budget are two layers.** The Baskets page is an overview of every basket and is never limited to one month. Only the Budget page is tied to a month.
- On the Baskets page, each basket shows a short summary: what it needs this month and what comes next, such as "Nothing this month, 60 000 in 5 months". To see one month, people filter the list or open a basket.
- A basket is a plan. It is **income** (a lump sum or bit by bit), **expense** (one-time or recurring) or **savings** (into a savings wallet).
- A basket holds items. Each item has a category, a due date and a wallet.
- Every expense sits in a basket. Each month has its own **one-time basket** for that month's extra expenses.
- A basket can be shared or printed like a receipt, and the user chooses what it shows.
- **Investment basket (James, 22 December 2026).** A switch in the New basket and Edit basket forms, for things to pay for; nothing else about the basket looks different. It plans what will be spent to invest. Every expense recorded in it is an ordinary expense (the money leaves the wallet and counts in the budget and for the income it was planned from) and is also money put into an investment. Each item has one investment: the first expense makes it, later ones add to it, and after it is closed the next one starts another. Changing or deleting the expense changes the investment; an investment left with nothing in it goes too, unless somebody has filled it in. Marking a basket that already holds expenses offers to bring them in. Turning the switch off keeps the investments already made.

### Investments (19 December 2026)
- An investment is money put into something that should pay back: a business, a bond, a scheme. It mirrors a debt you are owed, and sits under **Track**, next to Debts.
- Each one has a name, who runs it, the amount put in, the wallet it came from, a start date, an optional end date, and an optional date the capital comes back (for bonds).
- Expected returns have a cadence (every day, week, month or year) and are either a **fixed amount** or a **percentage of what was put in**. Returns land in a chosen wallet, and show in the Payments calendar.
- A return is recorded against its investment, either from the investment or as an income in a new entry ("Basket or investment"). A late return shows as overdue, like a debt payment.
- **Recovered** is returns received divided by everything put in. **Still to recover** is what is put in minus returns. After that point every return is profit.
- **Paid from income (22 December 2026):** an investment's page says which income its money came from, with a link to that income, and lets people change it for each payment. It is the income the expense was paid from, or the one its basket item is planned from.
- **Reinvesting** happens later, from the wallet: returns sitting in a wallet are moved back into the investment and count as more money put in. There is no reinvesting while recording a return.
- **Add more money** puts fresh money in from a wallet. Closing asks how it ended: money taken out, a share sold, or a failure (what did not come back is a loss).
- **What is in a wallet:** every wallet shows its money by where it came from: free money (income and transfers in), returns from each investment and savings. Spending uses free money first, then returns. Savings are never touched unless the user chooses.
- **Payments over time (James, 24 December 2026).** An investment can have regular payments: money put in or returns received, every day, weekday, week or month, a usual amount each time. People set the day the first payment was made, even before Dredda. A stretch paid before Dredda (from one calendar day to another) counts as paid and moves no wallet. A gap is a stretch when no payment was made, picked on a real calendar; it shows as missed. Every day from the first payment to today is paid in Dredda, paid before Dredda, missed, or still due, and the summary says so. A larger payment is recorded on the day it was made and fills the days it covers: the missed days before it (filled back), the days after it (paid ahead), or only its own day with the rest as extra. The same Regular payments block is in New investment, Edit investment and Turn into an investment. A payment that fills missed days before it shows as paid late, and one that covers days after it as paid ahead; the key reads "Paid late or ahead". The usual amount can change from a date (for example 5 050 until 30 Nov, then 6 000 from 1 Dec): the schedule keeps each amount with the day it starts, every due day uses the amount in force that day, and Regular payments has "Change the amount from a date" under the amount (James, 24 December; the control is not drawn yet). Reports name the investment, the group that runs it and the member paying.
- **Investment page:** Paid so far (card), Paid with a bar, Payments over time (by month or by week: paid against due, before Dredda in grey, gaps marked), Every day (a month calendar: paid, paid on another day, paid before Dredda, missed, due today), Gaps and earlier payments, Payments, History.
- **Reports:** the download button (icon only) opens a menu anchored to it: a statement for any dates, or a weekly report. Both are PDFs under the investment's own name; Dredda shows only as the tracker, at the foot of the page. Share or download.

### Budget
- A month's budget builds itself from the baskets. There is no "Edit budget" button; changes go in the three-dot menu.
- It shows expected income, planned and unplanned money, what has come in, what is paid, the transfers needed and done, and unplanned spending.
- The month and year sit on the top card and can always be changed there. Past months can be viewed. Tapping the small date opens the month pop-up.
- A month can be exported as a PDF.

### Categories and people
- Categories come pre-filled. There is no categories page; people adjust them in settings.
- No profile photo uploads. Use the avatars in the design file.

## 4. Navigation

| Size | How people move around |
|---|---|
| Web | A navigation drawer on the left (20 December 2026), 256 wide, open by default and collapsible to a 72 wide icon rail. Top to bottom: logo and collapse button, Search (Ctrl K), Home and Add entry (a plain item like the others, not a button), then Track, Plan and Review groups, with Settings and the profile (Ama) at the bottom. The items spread to fill the screen height so the drawer never scrolls, with at least 40 px and a line between Review and Settings. The top nav bar and its hover menus are gone |
| Tablet | A 64 wide icon rail on the left: menu, Search, then Home, Add entry and the page icons spread down the screen, Settings and the profile. The menu button slides the full drawer over the page |
| Mobile | A bottom bar fixed flush to the bottom of the screen, never floating: Home, Wallets, a plus button, Baskets, Budget. Home also keeps its row of quick actions and the menu drawer. The bar replaces the floating plus button, and should replace the button that scrolls back to quick actions |

The menus group pages like this:

- **Track:** Transactions, Wallets, Debts, Investments
- **Plan:** Budget, Baskets, Payments calendar
- **Review:** Analytics, Forecast
- **Account:** Profile, Settings, Categories, Help, Sign out

Home is the hub. It shows the total, spendable and savings, some wallets, recent transactions and a small spending pie chart. Money that needs moving between wallets shows on web; mobile only hints at the next payment.

## 5. Design rules

### Layout
- One clear main heading per page. Nothing else should read like a heading.
- Cards are only for the main Dredda card and the wallet cards. Analytics is the one exception: its question cards are white panels with a thin outline and no shadow, as the brief asked. Other sections sit on white, with light off-white gaps between them and thin lines between columns.
- Every basket and budget page opens with one solid Dredda card for the main amount, with plain figures beside it.
- **Dates on cards stay small.** Never the main thing on a card. Under the card's label, write a three-letter month and the year in caption size with a small down arrow, such as "Dec 2026". No background, no back and forward arrows. Tapping it opens the month pop-up.
- Lists open as one plain list with a summary on top, never split into sections.
- **A list with kinds uses small tabs** (22 December 2026): the list's name on the left, a compact tab control on the far right of the same row, never the full width. No stacked or foldable sections. On mobile it is one drop-down button in the same place, its menu anchored under it. Nothing may run off the screen.
- **Filter and sort work like Notion's on every list** (18 December 2026): one Filter and one Sort button, active ones shown as chips with Add filter and Clear, choose a field, then its condition or values; dates use quick choices or a calendar range. The pattern is on the Components page as `Pattern/Filter and sort`. Use the same **Filter** button everywhere. Use tabs only to switch between the kinds in a list, with no numbers in them.
- One show or hide amounts button per page, never one per card.
- **Back buttons (20 December):** every page below a main page has a back arrow at the start of the title row, on web, tablet and mobile. Main pages opened from the drawer, rail or bottom bar (Home, Transactions, Wallets, Debts, Investments, Budget, Baskets, Payments calendar, Analytics, Forecast, Settings) have none on web and tablet.
- **Page title and all page buttons share one row.** Any button that is not in the nav bar shows only an icon, no text.
- **Context menus and pickers are anchored to the button that opens them**, on every size. Never a bottom sheet.
- **A calendar view must be a real month grid.** Mobile Forecast has no calendar view, only the board.
- Payment cards are big enough to read and carry the name, amount, due date, basket and wallet.
- On web, login forms take half the screen, not the centre.
- Input fields are white with a thin outline, never grey.
- **New direction, from `Design Inspo/Budgets`:** The main card holds the total, a thin line and two supporting figures. On desktop, the summary sits in a 400 wide left column and the list or chart in the 848 wide right column. Done on all the Baskets list screens except the empty one, and on the main Budget screen. Budget's other screens still show the older layout.
- **Inside a basket (18 December):** no back button row on web or tablet; the three-dot menu sits right after the page title. The basket card shows the whole basket, never a month. Choosing a month and filtering items live in the three-dot menu (Edit basket, See one month, Filter items, Share or print). On desktop the figures beside the card are a bordered grid of 3 columns and 2 rows; tablet and mobile keep 2 by 2.
- Forms are full screen on mobile and a pop-up on tablet and desktop. New entry is the exception: a page of its own on every size.
- **Pop-ups are wide (James, 22 December 2026):** a pop-up in the middle of the page takes at least 70% of the window's width on tablet and desktop, up to 1600. Its fields sit two to a row, longer text keeps to a readable line, and its buttons sit on the right at their own size, never stretched across. The frames in the design file still show the older, narrow pop-ups; this rule wins.
- **Borrowed money in Analytics (James, 22 December 2026):** a loan counts as money in for the period it arrives, shown as Borrowed on top of Earned in the bars of "Am I spending less than comes in?" (it was "than I earn?"), and the sentence says how things stand without it. "Did income arrive as expected?" and the months in which money was kept go by earned income only.
- **Dredda cards (19 December):** label at the top, the amount, then the note (such as "Across 2 debts") just under the amount, then the line and the chip rows. The mixed debts card is labelled "Total Debt", as James set it.
- Keep it simple, but never bare. Do not ask people for data the app already has.

### First start, check-ins and feature requests (21 December 2026)
- After Confirm PIN on a new account: a four-screen walkthrough (wallets, recording, baskets, what is coming), then Your categories (keep, rename by tapping, remove with the x, add; Undo after a removal), then the first money check-in. Every step can be skipped: Skip on the walkthrough goes to categories, Skip on categories goes to the check-in, Not now goes to Home.
- **Money check-in:** 8 questions (agree scale, choices and one written answer), about 2 minutes, at the start, after 3 months and after 6 months. When one is due a dialog shows after sign in, with Start and Not now; it can also be found in Settings, Money check-in. After a later check-in, "Since you started" compares answers then and now. Who gets which survey is chosen by the team in the operations portal, which is built later and not designed here.
- **Request a feature (Settings):** name it, how you wish it would work, how you do it today, optional place in Dredda, and permission to email. "Your requests" lists each one with its status: Received, Planned or Built.

### Currency (21 December 2026)
- Every amount shows in one chosen currency. Switching it (for example to naira in Lagos) converts every amount in the app, old records included, so 24 dollars never shows as 24 naira. A banner says which currency is showing, with a way back to the home currency.
- Card and bank spending converts at the market rate on the day it happened. Cash converts at the rate of the exchange that produced it, which people record in Settings, Currency, Record an exchange (what they gave, what they got, the date; Dredda shows the rate and how it compares with the market).
- Each wallet holds an amount and a currency. Temporary travel wallets are a separate feature for later.

### Wallet cards
- **Twelve colours (21 December 2026):** Red, Wine, Black, Gunmetal, Slate, Silver, Off-white, Forest, Ocean, Plum, Ochre, Clay, each a variable `wallet/<name>`. White text on the dark ones, black text on Silver, Off-white and Ochre. The picker shows two rows of six beside a card, or one row of twelve when it starts at the left margin. The spec is on Components, frame 476608.
From top to bottom: wallet type, the wallet's own name, the coin pattern, the amount, then WALLET NUMBER in small capitals with the number at the very bottom.

- Always tall and narrow, one solid colour, with a soft shadow. Off-white is allowed, plain white is not.
- No logo, date created or lock icon.
- Blocked or savings wallets use the leaf (Growth) pattern, or the half-filled house, instead of the coin. Every other card uses the coin.

### Brand
| Colour | Hex | Use |
|---|---|---|
| Black | `#0B0B0D` | Text, weight |
| Burgundy | `#6D0A20` | The brand: cards, links, secondary buttons |
| White | `#FFFFFF` | The everyday background |
| Silver | `#BEC5C2` | Quiet panels and lines |
| Gunmetal | `#373A3F` | Cards, dark panels |
| Amaranth | `#D62C52` | The main button only |
| Success | `#1F7A4D` | Always with an icon and words |
| Warning | `#8A5A00` | Always with an icon and words |

- Problems are shown in black with an icon. Red is the brand colour, so it never means an error.
- Charts use light shades, such as `#E592A4`, `#F0C2CC` and `#999DA4`, not the deep brand colours.
- The palette must not feel pink. James finds pink too feminine for the brand.
- **Logo:** black and burgundy on white, or all white on a colour. Never across two backgrounds. The right half is always higher.
- **Pattern:** built from half coins. Use only the brand's own patterns, and keep them subtle in the app. Pictures should represent Africa, not only Cameroon.
- **Type:** Sora SemiBold for headings and amounts, Inter for everything else.
- **Voice:** a friend who is good with money. Warm, plain and brief. Never make people feel guilty.

### Type and spacing
| Style | Desktop | Mobile |
|---|---|---|
| h1 | 48 / 53 | 32 / 35 |
| h2 | 36 / 41 | 28 / 32 |
| h3 | 28 / 34 | 24 / 29 |
| h4 | 22 / 28 | 20 / 25 |
| lead | 20 / 29 | 18 / 26 |
| body1 | 16 / 24 | 16 / 24 |
| body2 and label | 14 / 21 | 14 / 21 |
| caption | 12 / 17 | 12 / 17 |
| label3 (WALLET NUMBER) | 10 / 14 | 10 / 14 |

Size / line height, in px. Spacing steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80. Corners: 4, 8, 12, 16, and fully round for buttons.

| Screen | Frame | Content starts at | Content width |
|---|---|---|---|
| Mobile | 390 x 844 | 24 | 342 |
| Tablet | 898 x 1194 (834 plus the 64 rail) | 104 | 754 |
| Desktop | 1664 x 900 (1440 plus room for the 256 drawer) | 304 | 1312 |

On 20 December 2026 the desktop and tablet frames were widened instead of squeezing every layout: the content kept its size and moved right of the drawer or rail, and up by the old 84 high top bar.

The file has 319 variables with light and dark values. Use them instead of typing colours in. In Figcraft, the command `variable.export` gives them as CSS, Tailwind, JSON or Dart.

## 6. What is designed

| Page in the file | Covers |
|---|---|
| Components | Tokens, buttons, inputs, navigation, tables, charts, PIN pad, avatars, icons, patterns |
| Login | Welcome, sign in, create account, confirm email, create PIN, forgot password, returning user with a 5-digit PIN, wrong PIN, too many tries |
| Home | First view, scrolled, menus, add an entry, amounts hidden, web menus, wallet types. Added 19 December 2026: Home with "Unaccounted for" after a balance check. Money to move no longer has From and To tags |
| Wallets | List, filter, empty, details, create in 3 steps, edit, block and unblock, delete, cash flow periods. Added 19 December 2026: what a wallet can cover (committed this month, free after that, the next 30 days, a balance check for the wallet). Also added: what is in a wallet (free money and returns, with the spending order and Reinvest returns) |
| Transactions | List, sort, filter (choose a field, wallet, name, date with a calendar), filtered list, choose several, delete, share chosen, print or share a period, transaction details, share one transaction, one basket item's history. Added 18 December 2026; filters and sort work like Notion's, as in the old Dreda app. Added 19 December 2026: add a transaction to a basket later, from its details |
| Investments | Added 19 December 2026. List with what is still to recover, returns so far, recovered and profit; empty state; one investment (Poultry farm) and one with a late return (Motorbike taxi), each with returns, payback, details, coming up and history; investment menu; new investment (fixed amount) and edit (Treasury bond, a percentage); delete; record a return; reinvest returns from a wallet; close the investment |
| Debts | Added 19 December 2026. List with what you owe and are owed, filter, filtered, empty; one debt without and with interest (repayment history split into interest and the amount borrowed), debt menu; new debt, new debt with interest and a payment plan, edit, delete; record a repayment, plan a repayment, payment plan; close a debt, debt closed with Undo; income you borrowed (creates a debt), a loan you expect with what it will pay for; debt PDF |
| Analytics | Added 19 December 2026. Nine question cards (how the month went, spending against earning, where money went, planned against unplanned, income on time, savings, debt, untracked money, cost of moving money), each with one figure and change, one chart and one sentence; choose a period, this year, filter, filtered, not enough data yet |
| Payments calendar | Added 19 December 2026. Paid, still to pay and overdue on the main card; a real month grid with dots; one list, overdue first, then this week, then later; a day chosen; filtered; nothing due; payment menu with Pay (opens the filled-in expense), Close for this month and Postpone. Ready to pay: tick payments the money can cover, change a wallet, pay them all at once with Undo |
| Forecast | 6-month cash forecast: lowest point card, money left each month against a cushion, 'If things go on like this' simulator, calendar and board views where one-off payments move between months, trying a change before keeping it. Added 18 December 2026 |
| Settings | Profile, preferences, sign out; reconcile wallets (count, check, unaccounted money report); import CSV (file, match columns, check repeats by ID and by same date, amount and wallet, done); export; notification centre; Command K search. Added 18 December 2026. Added 19 December 2026: history of balance checks with Revert; archived baskets with Restore and Delete; notifications with Mark paid, Ready to pay, Snooze and Mute this type |
| Baskets | List, filter, empty, five example baskets, menu, filter items, receipt |
| Budget | This month, choose a month, plan what is left, menu, unplanned spending, next month, past month, PDF. Added 19 December 2026: a basket item over plan (cover it from other baskets, say why, "Over, explained" with Money moved and Undo); money left (move it to a basket, savings or next month, with 25%, 50% and All); item menu, change one month's amount, skip a month, close a basket for the month with "How did it go?"; income plan (expected, received, given a job, not planned yet); money to move per pair of wallets, record a move, paid another way |
| Forms | New transaction (all four types), selectors, templates, new basket, basket item, one-time expense, edit and delete basket, share or print. Added 19 December 2026: step 1 with Debt as a fifth type (Home's Add entry now opens it); expense with "Paid from income", Pay in full and what saving will do; expense with "Not sure yet"; expense and transfer from Unaccounted money; income that explains a check; basket item paid in parts, with not before, needed by, remind me and a shopping list; income item expected or confirmed; savings basket with a target amount and date |

Frames are named `Mobile / ...`, `Tablet / ...` and `Desktop / ...`. The appendix lists every screen with its layer ID.

**Prototype links.** The main paths through wallets, baskets, budget and forms were linked for preview as they were built. The Login page was linked end to end on 20 December 2026: Welcome, sign up, sign in, setting a PIN, forgot password, forgot PIN, entering the PIN and too many tries. These were left unlinked: the month on the Shop sales and One-time baskets (the pop-up is drawn for Monthly bills), filters, cash flow periods, Undo, "See all" in wallet history and "Coming up", "Ways to make it fit", and the wallet selectors on income, savings and transfer.

On 19 December 2026 the new pages were linked to Home and the web menus: Track to Debts, Plan to Payments calendar, Review to Analytics, the matching quick actions and drawer items, Home's Bills due to Ready to pay, the calendar's Open, Money to move, and the Budget card to the income plan. Add entry on every page opens the new step 1. Filters, Print, Undo and most "See all" links on the new pages are drawn but not linked.

### Sample data
Reuse this so the totals keep matching. The user is **Ama** and today is **Tuesday 15 December 2026**.

| Wallet | Type | Amount (FCFA) | Short name |
|---|---|---|---|
| Everyday | Current account | 332 000 | EVD |
| MTN Mobile Money | Mobile money | 45 000 | MTN |
| Cash bag | Cash | 35 000 | CSH |
| Rainy day | Savings, blocked | 188 000 | RNY |
| **Total** | | **600 000** | 412 000 spendable |

December budget:

| Figure | Amount (FCFA) |
|---|---|
| Money expected | 400 000, of which 130 000 is in |
| Planned expenses | 294 000, of which 172 000 is paid |
| Planned savings | 50 000, of which 25 000 is saved |
| Not planned yet | 56 000 |
| Unplanned spending | 26 000 |
| Total spent so far | 198 000 |
| Bills still due | 76 000, in 5 payments |

There are 11 baskets. Regular spending is 294 000 a month, regular income 400 000 and regular savings 50 000. Holiday trip costs 185 000 in January, and Car insurance 60 000 in May.

MTN Mobile Money needs 71 000 for its bills and holds 45 000, so 26 000 must be moved. Of its 45 000, 20 000 is free money and 25 000 is returns from Motorbike taxi.

Investments (open):

| Investment | Run by | Put in | Returns | Returns so far | Still to recover | Returns go to |
|---|---|---|---|---|---|---|
| Poultry farm | Brother Paul | 350 000 (300 000 on Mon 1 Jun, 50 000 reinvested on 2 Nov) | 25 000 a month, fixed, on the 1st | 150 000 (43%) | 200 000, about August 2027 | Everyday |
| Motorbike taxi | Joseph | 450 000 on Mon 7 Sep | 12 000 a week, fixed, on Mondays. Mon 14 Dec is overdue | 156 000 (35%) | 294 000 | MTN Mobile Money |
| Treasury bond | BEAC | 500 000 on Thu 15 Jan 2026 | 6% a year, first 30 000 on Fri 15 Jan 2027 | 0 | 500 000, back on Mon 15 Jan 2029 | Everyday |
| **Total** | | **1 300 000** | 73 000 expected in December | **306 000 (24%)** | **994 000** | |

Everyday holds 100 000 in Poultry farm returns. Profit so far is 15 000, from Market stall, which is closed. The menu already says Debts are **65 000 to pay**, so start the Debts page from that figure.

### Landing (page 424877)
A public page that explains Dredda and installs it. Dredda will be built with Expo and shipped as an installable web app (PWA). Redesigned again on 20 December 2026 after James said the first version was not good enough: it follows monzo.com more closely (big rounded colour tiles, short punchy headlines, product screens everywhere) and borrows from James's reference shots (a dark hero with a product window and floating cards, three cards with live UI previews, tall photo cards for each audience, bento figures, numbered steps, a photo with a dark quote card, and a dark closing panel). No video; images and light motion only.

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 Landing page | Landing page | 424880 | 426560 | 428558 |
| 2 Installing | Install Dredda (Chrome, Edge, Android) | 430571 | 432266 | 434279 |
| 2 Installing | Add to Home Screen (Safari; Add to Dock on a Mac) | 436305 | 438005 | 440023 |
| 2 Installing | Installed (button reads Open Dredda) | 442054 | 443734 | 445732 |
| 3 Install set-up | App icon and install set-up | | | 447745 |
| 4 Scroll reveals and micro-interactions | Motion | | | 447840 |

- Order: black hero with rings ("Big plans start small." in white, "Dredda helps them grow." in red, Install Dredda, a "Made for people who care about their spending" pill, the desktop Home screen in a browser window with two floating cards; mobile shows the phone Home screen); a strip of the places money lives; "Everything your money needs", three cards (Money to move preview, a photo card, Payment recorded preview); "Swap the notebook for something smarter", four Monzo style tiles (red: Bills sorted before payday; black: Payments calendar; ivory: Forecast; pink: Spend without the guilt, with a shop photo); "Your month, clear as day" bento (six month bars, 72% planned, savings card); "Made for the way you earn" with four tall photo cards (a sideways carousel on mobile, 2 by 2 on tablet); "Set up in about five minutes" steps beside the Welcome screen; "Built so you stay in control" photo and four tinted rows; a quote; four figures; install band; questions; black closing panel with the phone; black footer.
- No small tag or badge above headings anywhere on the page (James, 20 December). Sections start with the heading.
- The quote from "Mireille, Trader, Douala" is a placeholder. Its layer says so. Replace it with a real quote before launch. The four figures are product facts (6 months ahead, 5 kinds of wallet, 0 FCFA to install, 1 tap to hide amounts), not user numbers.
- Desktop content is 1200 wide, centred, in a 1440 frame. The header sits on the black hero in white.
- Built by `lp3.py` (lp2_head + lp3_body + the old install screens, motion and tail) in the scripts workspace.
- Motion (frame 447840): sections fade up 24 px over 450 ms; the hero headline rises line by line, then the product window lifts and the floating cards drift in and gently bob; phones rise inside their tiles; audience cards snap sideways on mobile; figures count up and the forecast bars grow; the header turns solid once the hero scrolls away; buttons press to 97%; questions open over 250 ms. Reduced motion leaves a plain fade.
- The hero says "Big plans start small." while the Welcome screen still says "Big plans need action." Pick one.

## 7. How to work in the file

1. Read `Dredda v1.3.figcraft` from disk. If it changed since the last save, James has edited it: take his version as the new starting point.
2. Look in `Design Inspo/` for a reference, and at the closest finished page for the pattern to follow.
3. Build on a work copy in the same folder, not in the live file. Earlier work used `.home-work.figcraft`.
4. Design all three sizes: mobile, tablet and desktop.
5. Look at every screen as an image. Check for cut-off or overlapping text, and that totals match the sample data.
6. Check that pages you did not mean to touch are unchanged, and that no prototype links are broken.
7. Confirm the live file still has not changed, then replace it with the work copy, once. Leave no extra files behind.
8. Ask James to close the file in Figcraft **without saving** and open it again. Saving from an old window would overwrite your work.
9. Tell him briefly what changed, then ask only the questions you need answered.

**Technical notes**
- A `.figcraft` file is a zip. `document.json` holds every page and layer.
- Figcraft can be driven from Claude through its connector on the Mac. `inspect_document` with `depth` and `fields`, and `screenshot` with a layer ID, are the most useful for reading.
- Ask for one page at a time. Very large reads have made the connection time out.
- Rebuilding a page gives its layers new IDs, so update the appendix if you do.
- The pages added on 19 December 2026 were generated by Python scripts that write `document.json` directly, in a temporary workspace that is not kept. Text widths were measured with the Inter and Sora font files.
- Home, Wallets, Baskets, Budget and Forms were generated by Python scripts in a temporary folder (`/tmp/g`) during the design chat. They are not saved in this folder, and I could not confirm they still exist. Do not depend on them. The design chat contains much of their code.

**How James works**
- His feedback often reads as dictated, so the spelling varies. "Dredder", "Dreader" and "dreaded" in his messages mean Dredda.
- A correction usually applies everywhere. If he fixes one card, fix every card like it.

## 8. What is left

### Pages to design, in suggested order
1. **Debts, Analytics, Payments calendar and Investments.** Designed on 19 December 2026. James to review.
2. **Transactions.** Designed on 18 December 2026. Still to do: a wallet's own history screen using the same list.
3. **Settings.** Still to do: categories, PIN and help.
4. **Build guide**, once the pages are agreed. It must explain behaviour the screens cannot show, such as scrolling, sticky bars, the button that returns to quick actions, how a repayment is split into interest and the amount borrowed, and that Dredda never works out transfer fees.

### Decided on 19 December 2026
- New entry is one page, after the Send Money reference in James's message of 19 December.
- Income stays as income baskets. Every basket item names the income that pays for it.
- Savings baskets have a target amount and a target date. There are no separate savings goals.
- Debt is a fifth type in step 1 of a new transaction, and Home's Add entry opens that same step 1.
- Money left at month end stays where it is, in every basket, unless the user moves it.
- Money to move has no From and To tags, as on transfers.
- Out of scope: anything about time or tasks, and fee estimates. The user types the charge on a transfer.
- **Investments (19 Dec).** Under Track, next to Debts. Returns can be a fixed amount or a percentage, every day, week, month or year. Reinvesting happens later, from the wallet, not while recording a return. Spending uses free money first, then returns; savings stay put unless chosen. A new icon, `Icon/Growth` (a coin with a rising arrow), is in `Spec/Icons/Money` on Components.

- **New entry, on one page (19 Dec).** Every add button now opens one page, after the Send Money reference. A banner at the top sums up the entry; tapping it opens a panel anchored under it to change the type (expense, income, savings, transfer, debt), basket, item, wallets, charge, and date and time. The amount sits in the middle with a wallet chip and a date chip. Mobile and tablet have a number pad with a 000 key; desktop types the amount, with no pad. The older step 1 and step 2 screens are still in Forms but are no longer linked; delete them once James agrees.
- **New entry look (19 Dec).** The page is a very soft off-white (`bg/ivory`, #F7F7F5 since 21 December 2026, a new variable) and everything you can tap is a white surface with a soft shadow: no borders and no grey. Choices open with a small arrow pointing up and right instead of a drop-down chevron. The chosen type is solid burgundy. Laid out like the Send Money reference: back button, centred title and templates button; a summary card (type and a one-line summary, with a Change link that opens the details panel); one white card with the amount, a dotted line and "Add a note..."; the number pad with white keys; Save. Wallets, date and time live in the details panel.
- **Title row.** Filter, print and every other page icon sit on the title row with the add button. On mobile Transactions the Select button was removed to make room; selecting starts with a long press on a row.

### Decisions James still needs to make
The middle column is what the design does today.

| Question | Now | Why it matters |
|---|---|---|
| Does "Money to move" count income that has not arrived? | No | Budget logic |
| Should recent transactions on Home have a filter? | No | Consistency |
| Must people confirm their email before creating a PIN? | Yes | Sign up |
| How many wrong PINs are allowed? | 5, then sign in with password | Security |
| How long can a deleted wallet be restored? | 30 days | Data storage |
| Is it called a bank at launch, or positioned as a tracker first? | Undecided | Legal and marketing |
| What will it be built with? | Undecided. The older Dreda is a Next.js app | Build guide |
| Will it launch in French as well? | English only. Some French lines were drafted | Text length, launch |

### Known mismatches to fix
- **Slogan.** The Welcome screens say "Big plans need action." The last direction recorded in chat was "Big plans start small." The brand book still says "Show up for your money.", which James rejected. Confirm the line, then update the brand book and its PDF.
- **Welcome text.** It promises "there's more left for the things you're planning". A tracker cannot guarantee that, so consider softer wording.
- **School spending.** Home shows 18 000 spent on school fees, while the December budget shows 0 of 32 000 paid in School. Check which is right.
- **Old Add an entry screens.** Home's section 4 (Add an entry) is no longer linked. Add entry opens the new step 1 on Forms. Delete the old screens once James agrees.
- **Still to pay.** The Payments calendar counts debt repayments, so it shows 81 000 still to pay, while Home's Bills due stays at 76 000 (budget items only). Decide whether Home should count repayments too.
- **Balance check date.** The reconcile screens say the last count was on 16 Dec, the day after today in the sample data. The new screens follow them.
- **Chart colours.** The `chart` variables still hold the deep brand colours, but the screens use lighter shades. Update the variables before building.
- **Page margins.** The `layout` variables say 80 on desktop and 16 on mobile. The screens use 64 and 24. Follow the screens.
- **Old Baskets page behind pop-ups.** On tablet and desktop, the New basket forms still show the older Baskets page, dimmed, behind them. Replace it with the overview.
- **Investments not yet shown elsewhere.** Home does not show investments, Analytics has no returns card, the Payments calendar and Forecast do not yet draw expected returns, and Add more money and a closed investment are listed in the menu but not drawn. The mobile Menu drawer is now 886 tall because of the extra row.
- **Leftover components.** Kanban, task rows and calendar events came from the base file and are not part of Dredda.

### Before launch
- Get legal advice before using the word "bank". Real accounts are planned through a licensed partner.
- Have the name and slogan checked for trademarks.
- Dark mode exists in the variables, but no app screens have been designed in it.
- Screens for loading, no connection and failed saving are not designed. The Components page has basic loading and error blocks.

## 9. When a page is finished

- [ ] Designed for mobile, tablet and desktop
- [ ] One main heading, and no unnecessary cards
- [ ] Empty, filtered and error states included where they apply
- [ ] Everything can be created, viewed, edited and deleted, except calculated figures
- [ ] Amounts match the sample data
- [ ] Colours and text use the file's variables and styles
- [ ] Nothing is locked, and no auto layout was added
- [ ] No em dashes
- [ ] Saved once into `Dredda v1.3.figcraft`, with no extra files left behind
- [ ] This document updated

## 10. Message to start the next agent with

> Read `dredda-project-handover.md` in the Dredda design folder first, then look at the Home, Debts, Payments calendar and Budget pages in `Dredda v1.3.figcraft` and the images in `Design Inspo`. Apply my review notes on the pages added on 19 December 2026, following the handover's rules. Before you start, ask me only the decisions the changes depend on.

## Appendix: every screen and its layer ID

IDs are correct for the file saved on 17 December 2026. Each row lists the mobile, tablet and desktop frames.

### Login (page 58522)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 0 Welcome | Welcome | 60558 | 60583 | 60608 |
| 1 Sign in | Sign in | 58525 | 59288 | 59875 |
| 1 Sign in | Sign in, wrong password | 58566 | 59328 | 59915 |
| 2 Create an account | Create account | 58614 | 59367 | 59954 |
| 2 Create an account | Confirm email | 58665 | 59416 | 60003 |
| 2 Create an account | PINs do not match | 59101 | 59436 | 60023 |
| 2 Create an account | Create PIN | 59171 | 59503 | 60090 |
| 2 Create an account | Confirm PIN | 59230 | 59551 | 60138 |
| 3 Forgot password | Forgot password | 58705 | 59606 | 60193 |
| 3 Forgot password | Reset link sent | 58745 | 59635 | 60222 |
| 3 Forgot password | New password | 58785 | 59655 | 60242 |
| 3 Forgot password | Password changed | 58826 | 59682 | 60269 |
| 4 Returning user | Enter PIN | 58866 | 59699 | 60286 |
| 4 Returning user | Wrong PIN | 59030 | 59757 | 60344 |
| 4 Returning user | Forgot PIN | 58950 | 59827 | 60414 |
| 4 Returning user | Too many tries | 58990 | 59858 | 60445 |
| 5 Signing in on a device (20 Dec) | Set a PIN for this device | 447932 | 447974 | 448019 |
| 5 Signing in on a device | Confirm PIN, this device | 448064 | 448107 | 448153 |
| 5 Signing in on a device | PIN set | 448199 | 448213 | 448229 |
| 6 Coming back after time away | Locked after time away | 448248 | 448294 | 448342 |

### Home (page 61436)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 Home | Home | 86403 | 86782 | 87195 |
| 1 Home | Home, full page | 86546 |  |  |
| 2 Scrolled | Home, scrolled | 87619 | 87711 | 87930 |
| 3 Menu open | Menu | 88227 | 88469 |  |
| 4 Add an entry | Add an entry | 89005 | 89200 | 89414 |
| 5 Amounts hidden | Home, amounts hidden | 89684 | 89821 | 89981 |
| 7 Wallet types | Wallet card types | 90924 (single frame) | |  |
| 9 Navigation drawer | Account menu (from the profile) |  |  | 341469 |
| 9 Navigation drawer | Drawer collapsed to a rail |  |  | 341951 |
| 9 Navigation drawer | Drawer open over the page |  | 342494 |  |

### Wallets (page 90996)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 All wallets | All wallets | 90999 | 91080 | 91198 |
| 1 All wallets | Filter wallets | 91354 | 91474 | 91632 |
| 1 All wallets | No wallets yet | 91828 | 91840 | 91868 |
| 2 Wallet details | Wallet details | 91937 | 92201 | 92525 |
| 2 Wallet details | Choose a period | 92883 | 93166 | 93509 |
| 2 Wallet details | Filter history | 93886 | 93992 | 94363 |
| 3 Create a wallet | New wallet, step 1 | 94770 | 94834 | 95033 |
| 3 Create a wallet | New wallet, step 2 | 95270 | 95334 | 95536 |
| 3 Create a wallet | New wallet, step 3 | 95776 | 95848 | 96037 |
| 3 Create a wallet | Wallet created | 96264 | 96360 | 96496 |
| 3 Create a wallet | New wallet in the list | 96670 | 96763 | 96893 |
| 3 Create a wallet | New wallet, name already used | 97061 | 97130 | 97334 |
| 4 Edit a wallet | Edit wallet | 97578 | 97684 | 97958 |
| 5 Block and unblock | Block money | 98274 | 98359 | 98546 |
| 5 Block and unblock | Wallet blocked | 98773 | 98836 | 99005 |
| 5 Block and unblock | Spend from a blocked wallet | 99212 | 99300 | 99493 |
| 5 Block and unblock | Transfer from a blocked wallet | 99724 | 99781 | 99998 |
| 5 Block and unblock | Unblock money | 100253 | 100335 | 100522 |
| 6 Delete a wallet | Delete wallet | 100749 | 100863 | 101173 |
| 6 Delete a wallet | Wallet deleted | 101523 | 101598 | 101692 |
| 7 Cash flow periods | Cash flow periods | 101826 (single frame) | |  |

### Baskets (page 102112)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 All baskets | Baskets | 102115 | 102275 | 102504 |
| 1 All baskets | Filter baskets | 102772 | 102935 | 103217 |
| 1 All baskets | Baskets, January only | 103538 | 103641 | 103780 |
| 1 All baskets | No baskets yet | 103958 | 103970 | 103998 |
| 2 Inside a basket | Monthly bills basket | 104067 | 104202 | 104362 |
| 2 Inside a basket | Holiday trip basket | 104561 | 104668 | 104801 |
| 2 Inside a basket | Shop sales basket | 104973 | 105080 | 105210 |
| 2 Inside a basket | Roof repair basket | 105379 | 105471 | 105585 |
| 2 Inside a basket | One-time basket | 105738 | 105837 | 105959 |
| 2 Inside a basket | Basket menu | 106120 | 106248 | 106421 |
| 2 Inside a basket | Filter basket items | 106633 | 106795 | 107002 |
| 2 Inside a basket | Choose a basket month | 137418 | 137538 | 137690 |
| 3 What you share | Receipt, Monthly bills | 107250 (single frame) | |  |

### Budget (page 107296)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 This month | Budget | 107299 | 107502 | 107721 |
| 1 This month | Choose a month | 107979 | 108137 | 108383 |
| 1 This month | Plan what is left | 108668 | 108713 | 108899 |
| 1 This month | Budget menu | 109199 | 109349 | 109587 |
| 1 This month | Unplanned spending | 109864 | 110017 | 110191 |
| 1 This month | Filter unplanned spending | 110404 | 110540 | 110757 |
| 2 Next month | Budget, next month | 111015 | 111228 | 111457 |
| 3 A past month | Budget, past month | 111727 | 111887 | 112063 |
| 4 What you export | Budget PDF, December 2026 | 112280 (single frame) | |  |

### Forms (page 112443)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 New transaction, step 1: choose the type | Choose the type | 112446 | 112507 | 112734 |
| 2 Step 2: expense details | Expense details, empty | 113003 | 113075 | 113306 |
| 2 Step 2: expense details | Choose a basket | 113577 | 113686 | 113951 |
| 2 Step 2: expense details | Choose an item | 114256 | 114353 | 114606 |
| 2 Step 2: expense details | Expense details | 114899 | 114971 | 115202 |
| 2 Step 2: expense details | Choose a wallet | 115473 | 115567 | 115817 |
| 2 Step 2: expense details | Choose date and time | 116107 | 116274 | 116597 |
| 2 Step 2: expense details | Expense, not planned | 116960 | 117025 | 117249 |
| 2 Step 2: expense details | Choose a category | 117513 | 117610 | 117863 |
| 2 Step 2: expense details | Expense, from a template | 118156 | 118228 | 118459 |
| 2 Step 2: expense details | Expense saved | 118730 | 118808 | 118988 |
| 3 Step 2: income details | Income details, empty | 119210 | 119276 | 119501 |
| 3 Step 2: income details | Choose where it came from | 119766 | 119861 | 120112 |
| 3 Step 2: income details | Income details | 120403 | 120469 | 120694 |
| 4 Step 2: savings details | Savings details | 120961 | 121030 | 121258 |
| 5 Step 2: transfer details | Transfer details | 121528 | 121597 | 121825 |
| 6 Templates | Templates | 122095 | 122180 | 122421 |
| 6 Templates | New template | 122702 | 122768 | 122990 |
| 6 Templates | Edit template | 123252 | 123322 | 123548 |
| 7 New basket | New basket, type | 123816 | 123887 | 124165 |
| 7 New basket | New basket, things to pay for | 124429 | 124489 | 124759 |
| 7 New basket | New basket, items | 125015 | 125125 | 125445 |
| 7 New basket | New basket, money coming in | 125751 | 125825 | 126109 |
| 7 New basket | New basket, savings | 126379 | 126445 | 126721 |
| 8 Basket item | New basket item | 126985 | 127031 | 127207 |
| 8 Basket item | Edit basket item | 127412 | 127465 | 127675 |
| 8 Basket item | One-time expense | 127901 | 127948 | 128114 |
| 9 Edit or delete a basket | Edit basket | 128321 | 128373 | 128582 |
| 9 Edit or delete a basket | Delete basket | 128807 | 128889 | 129127 |
| 10 Share or print | Share basket | 129383 | 129489 | 129752 |
| 10 Share or print | Share budget | 130031 | 130155 | 130420 |

### Pages and sections added on 19 December 2026

IDs are correct for the file saved on 19 December 2026. Each row lists the mobile, tablet and desktop frames.

#### Home (page 61436)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 8 Unaccounted money | Home, unaccounted for | 270273 | 270274 | 270275 |

#### Wallets (page 90996)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 8 What a wallet can cover | Wallet details, what it can cover | 280118 | 280119 | 280120 |

#### Transactions (page 161984)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 7 Add to a basket later | Not in a basket | 244148 | 244150 | 244149 |
| 7 Add to a basket later | Choose a basket | 280519 | 280520 | 280521 |

#### Transactions (page 161984), edit a transaction (21 Dec)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 8 Edit a transaction | Edit transaction | 464920 | 465008 | 465537 |
| 8 Edit a transaction | Edit transaction, changed (mobile shows the Preview tab) | 466084 | 466175 | 466746 |
| 8 Edit a transaction | Edit transaction, choose a wallet | 467335 | 467445 | 467996 |

#### Debts (page 244155), new page

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 All debts | Debts | 244134 | 244137 | 244131 |
| 1 All debts | Filter debts | 244156 | 244157 | 244158 |
| 1 All debts | Debts you owe | 244159 | 244160 | 244161 |
| 1 All debts | No debts yet | 244162 | 244163 | 244164 |
| 2 One debt | Sewing machine | 245635 | 245636 | 245637 |
| 2 One debt | Debt menu | 245638 | 245639 | 245640 |
| 2 One debt | School fees loan, with interest | 245641 | 245642 | 245643 |
| 3 Add or change a debt | New debt | 247220 | 247221 | 247222 |
| 3 Add or change a debt | New debt, with interest and a plan | 247223 | 247224 | 247225 |
| 3 Add or change a debt | Edit debt | 247226 | 247227 | 247228 |
| 3 Add or change a debt | Delete debt | 247229 | 247230 | 247231 |
| 4 Repayments | Record a repayment | 249288 | 249289 | 249290 |
| 4 Repayments | Plan a repayment | 249291 | 249292 | 249293 |
| 4 Repayments | Payment plan | 249294 | 249295 | 249296 |
| 5 Close a debt | Close the debt | 250744 | 250745 | 250746 |
| 5 Close a debt | Debt closed | 250747 | 250748 | 250749 |
| 6 Borrowed money | Income you borrowed | 251575 | 251576 | 251577 |
| 6 Borrowed money | A loan you expect | 251578 | 251579 | 251580 |
| 7 What you export | Debt PDF, School fees loan |  |  | 252609 |

#### Analytics (page 252677), new page

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 Analytics | Analytics | 244136 | 244139 | 244133 |
| 1 Analytics | Choose a period | 252678 | 252679 | 252680 |
| 1 Analytics | Analytics, this year | 252681 | 252682 | 252683 |
| 2 Filter and empty | Filter analytics | 255650 | 255651 | 255652 |
| 2 Filter and empty | Analytics, Cash bag only | 255653 | 255654 | 255655 |
| 2 Filter and empty | Not enough data yet | 255656 | 255657 | 255658 |

#### Budget (page 107296)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 5 Over and under plan | Market food, over plan | 265247 | 265248 | 265249 |
| 5 Over and under plan | Cover the overspend | 265250 | 265251 | 265252 |
| 5 Over and under plan | Why it happened | 265253 | 265254 | 265255 |
| 5 Over and under plan | Over, explained | 265256 | 265257 | 265258 |
| 5 Over and under plan | Taxi to work, money left | 265259 | 265260 | 265261 |
| 5 Over and under plan | Move what is left | 265262 | 265263 | 265264 |
| 6 One item, one month | Electricity, December | 267380 | 267381 | 267382 |
| 6 One item, one month | Item menu | 267383 | 267384 | 267385 |
| 6 One item, one month | Change one month | 267386 | 267387 | 267388 |
| 6 One item, one month | Close a basket for the month | 267389 | 267390 | 267391 |
| 7 Income and money to move | Income plan | 244146 | 244154 | 244147 |
| 7 Income and money to move | Money to move | 244145 | 244144 | 244143 |
| 7 Income and money to move | Record a move | 268925 | 268926 | 268927 |
| 7 Income and money to move | Paid another way | 268928 | 268929 | 268930 |

#### Payments calendar (page 257755), new page

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 This month | Payments calendar | 244135 | 244138 | 244132 |
| 1 This month | A day chosen | 257756 | 257757 | 257758 |
| 1 This month | Filtered by wallet | 257759 | 257760 | 257761 |
| 1 This month | Nothing due | 257762 | 257763 | 257764 |
| 2 Act on a payment | Payment menu | 260576 | 260577 | 260578 |
| 2 Act on a payment | Close for this month | 260579 | 260580 | 260581 |
| 2 Act on a payment | Postpone | 260582 | 260583 | 260584 |
| 3 Ready to pay | Ready to pay | 244140 | 244141 | 244142 |
| 3 Ready to pay | One left out | 263246 | 263247 | 263248 |
| 3 Ready to pay | Change a wallet | 263249 | 263250 | 263251 |
| 3 Ready to pay | Paid, with Undo | 263252 | 263253 | 263254 |

#### Forms (page 112443)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 0 New entry, on one page | New expense | 292976 | 293046 | 293136 |
| 0 New entry, on one page | Expense details | 293228 | 293356 | 293504 |
| 0 New entry, on one page | New transfer | 293654 | 293724 | 293814 |
| 0 New entry, on one page | Transfer details | 293906 | 294030 | 294174 |
| 0 New entry, on one page | New income | 294320 | 294390 | 294480 |
| 0 New entry, on one page | Income details | 294572 | 294700 | 294848 |
| 0 New entry, on one page | New savings | 294998 | 295068 | 295158 |
| 0 New entry, on one page | Savings details | 295250 | 295374 | 295518 |
| 0 New entry, on one page | Debt repayment | 295664 | 295734 | 295824 |
| 0 New entry, on one page | Debt repayment details | 295916 | 296040 | 296184 |
| 11 New transaction, with Debt | Choose the type, with Debt | 244151 | 244153 | 244152 |
| 12 More on new expenses | Expense, paid from income | 272287 | 272288 | 272289 |
| 12 More on new expenses | Expense, not sure of the basket | 272290 | 272291 | 272292 |
| 13 Unaccounted money in entries | Expense from unaccounted money | 273456 | 273457 | 273458 |
| 13 Unaccounted money in entries | Transfer from unaccounted money | 273459 | 273460 | 273461 |
| 13 Unaccounted money in entries | Income that explains a check | 273462 | 273463 | 273464 |
| 14 More on baskets and items | Basket item, paid in parts, with a list | 275528 | 275529 | 275530 |
| 14 More on baskets and items | Income item, confirmed | 275531 | 275532 | 275533 |
| 14 More on baskets and items | Savings basket with a target date | 275534 | 275535 | 275536 |

#### Investments (page 296837), new page

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 All investments | Investments | 296842 | 296961 | 297085 |
| 1 All investments | No investments yet | 300067 | 300115 | 300164 |
| 2 One investment | Poultry farm | 297255 | 297396 | 297538 |
| 2 One investment | Motorbike taxi, a return overdue | 297731 | 297884 | 298038 |
| 2 One investment | Investment menu | 298232 | 298412 | 298593 |
| 3 Add or change an investment | New investment | 298827 | 298933 | 299168 |
| 3 Add or change an investment | Edit investment, Treasury bond | 299447 | 299553 | 299788 |
| 3 Add or change an investment | Delete investment | 300252 | 300270 | 300429 |
| 4 Returns and reinvesting | Record a return | 300641 | 300685 | 300883 |
| 4 Returns and reinvesting | Reinvest returns | 301121 | 301165 | 301350 |
| 5 Close an investment | Close the investment | 301588 | 301621 | 301795 |

#### Investments, section 6 Payments over time (24 December 2026)
Sample: Akwa tontine, run by Akwa Market Women, 5 050 every day from Wed 1 Jul 2026, paid from MTN Mobile Money. Paid before Dredda Wed 1 Jul to Mon 5 Oct (83 payments, 419 150). Missed Mon 10 Aug to Sun 23 Aug (14) and Mon 16 Nov to Sun 22 Nov (7). Fri 4 Dec 15 150 paid for 2, 3 and 4 Dec; Thu 10 Dec 15 150 paid for 10, 11 and 12 Dec. By Tue 15 Dec: 168 due (848 400), 146 paid (737 300), 21 missed (106 050), today due. It is a sample for this section only and is not in the Investments list totals.

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 6 Payments over time | Akwa tontine | 510577 | 510989 | 511469 |
| 6 Payments over time | Regular payments | 514564 | 513503 | 514014 |
| 6 Payments over time | Mark a gap | 515928 | 514683 | 515286 |
| 6 Payments over time | Record a payment, several days | 517206 | 516139 | 516653 |
| 6 Payments over time | Download a report | 512269 | 512622 | 513043 |
| 6 Payments over time | PDF / Statement, PDF / Weekly report | 512000 | 512141 | |

#### Wallets (page 90996), added for Investments

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 9 What the money is made of | Wallet details, what is in it | 302022 | 302303 | 302642 |

#### Forms (page 112443), added for Investments

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 15 Investment returns in entries | New income, a return | 303039 | 303237 | 303475 |
| 15 Investment returns in entries | Income details, a return | 303109 | 303327 | 303567 |

Home's Menu (88227) and tablet Menu (88469) include Investments, linked to the list. The desktop hover menus were removed on 20 December 2026 when the navigation drawer replaced the top bar.

#### Settings (page 178571)

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 7 Balance checks | Balance checks | 277316 | 277317 | 277318 |
| 7 Balance checks | Revert a check | 277319 | 277320 | 277321 |
| 8 Archived baskets | Archived baskets | 277950 | 277951 | 277952 |
| 8 Archived baskets | Delete an archived basket | 277953 | 277954 | 277955 |
| 9 Notifications you can act on | Notifications with actions | 278557 | 278558 | 278559 |
| 9 Notifications you can act on | Snooze or mute | 278560 | 278561 | 278562 |

#### Components (page 3), added 21 Dec

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| Wallet colours | Wallet colours |  |  | 476608 |

#### Login (page 58522), added 21 Dec

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 7 Email code and avatar | Wrong code | 470006 | 470059 | 470112 |
| 7 Email code and avatar | Code expired | 470165 | 470213 | 470261 |
| 7 Email code and avatar | Pick your avatar | 470309 | 470504 | 470699 |

#### Transactions (page 161984), added 21 Dec

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 9 New basket item from an entry | New item, choose a basket | 476734 | 476809 | 477256 |
| 9 New basket item from an entry | New item from the entry | 477754 | 477819 | 478255 |
| 9 New basket item from an entry | Item added | 478742 | 478970 | 479271 |
| 9 New basket item from an entry | Already in a basket | 479624 | 479651 | 480050 |
| 9 New basket item from an entry | Entry deleted | 480500 | 480515 | 480902 |
| 9 New basket item from an entry | No spending basket yet | 481340 | 481370 | 481772 |

#### Transactions (page 161984), added 21 Dec

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 10 Filter groups | Filter group | 482228 | 482542 | 482929 |

#### Forms (page 112443), added 21 Dec

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 16 Planned, unplanned or an emergency | Expense, an emergency | 474173 | 474314 | 474745 |
| 16 Planned, unplanned or an emergency | Income, unexpected | 475134 | 475268 | 475692 |
| 16 Planned, unplanned or an emergency | Where the kinds show |  |  | 476074 |

#### Added on 21 December 2026, afternoon

| Page | Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|---|
| Login | 8 First start | Walkthrough 1 | 483371 | 483481 | 483596 |
| Login | 8 First start | Walkthrough 2 | 483711 | 483801 | 483896 |
| Login | 8 First start | Walkthrough 3 | 483991 | 484157 | 484328 |
| Login | 8 First start | Walkthrough 4 | 484499 | 484810 | 485126 |
| Login | 8 First start | Your categories | 485442 | 485562 | 485687 |
| Login | 8 First start | Your categories, editing | 485812 | 485939 | 486071 |
| Login | 9 Money check-in | Check-in, start | 486206 | 486229 | 486257 |
| Login | 9 Money check-in | Check-in, a statement | 486285 | 486320 | 486360 |
| Login | 9 Money check-in | Check-in, a choice | 486400 | 486435 | 486475 |
| Login | 9 Money check-in | Check-in, in your words | 486515 | 486534 | 486558 |
| Login | 9 Money check-in | Check-in done | 486582 | 486591 | 486605 |
| Login | 9 Money check-in | Since you started | 486619 | 486673 | 486732 |
| Login | 9 Money check-in | Check-in due | 487919 | 488090 | 488569 |
| Settings | 10 Request a feature | Request a feature | 489119 | 489162 | 489490 |
| Settings | 10 Request a feature | Your requests | 489844 | 489883 | 490207 |
| Settings | 11 Currency | Currency | 490560 | 490614 | 490955 |
| Settings | 11 Currency | Choose a currency | 491322 | 491411 | 491787 |
| Settings | 11 Currency | Record an exchange | 492189 | 492230 | 492556 |
| Settings | 11 Currency | Home, in naira | 492908 | 493072 | 493544 |

#### Income (page 494015), new page, 22 December 2026
Built 22 December 2026 on the branch `build/income-feature`, at `/income`. It replaces the Income plan screens (244146, 244154, 244147). The other pages do not have Income in their menu yet.

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 All income | Income | 494016 | 494159 | 494397 |
| 1 All income | Income, list menu open | 494663 |  |  |
| 1 All income | Income, Investments tab | 494825 | 494921 | 495100 |
| 2 One income | Shop sales income | 495309 | 495464 | 495707 |
| 2 One income | Shop sales income, list menu open | 495978 |  |  |
| 2 One income | Shop sales income, unplanned | 496143 |  |  |
| 2 One income | Shop sales, money that came in | 496255 | 496398 | 496610 |
| 2 One income | Income menu | 496850 | 497038 | 497314 |
| 2 One income | School fees loan income | 497618 | 497715 | 497874 |
| 3 Plan an income | Plan this income | 498072 | 498155 | 498454 |
| 3 Plan an income | Plan this income, new basket | 498781 | 498893 | 499221 |
| 3 Plan an income | Plan this income, basket added | 499577 | 499674 | 499987 |
| 4 Turn an income into an investment | Turn into an investment | 500330 | 500414 | 500675 |
| 4 Turn an income into an investment | Rent from tenant, now an investment | 500964 | 501090 | 501292 |
| 5 Ways into Income | Budget, with Plan income | 501524 | 501699 | 501972 |
| 5 Ways into Income | Baskets, with Plan income | 502264 | 502415 | 502746 |
| 5 Ways into Income | Menu, with Income | 503106 |  |  |
| 5 Ways into Income | Home, with Income | 503360 |  |  |
| 6 Money that might come in | Income, January with a forecast | 503527 | 503678 | 503929 |
| 6 Money that might come in | Add income menu | 504208 | 504371 | 504629 |
| 6 Money that might come in | Money that might come in | 504915 | 505026 | 505353 |
| 6 Money that might come in | Loan that might come in | 505708 | 505813 | 505982 |
| 6 Money that might come in | It arrived, as planned | 506179 | 506274 | 506516 |
| 6 Money that might come in | It arrived, a different amount | 506786 | 506890 | 507141 |
| 6 Money that might come in | It is not coming | 507420 | 507479 | 507685 |
| 6 Money that might come in | Loan, after it arrived | 507919 | 508023 | 508189 |
| 7 One income, new design | One income, a loan | 508394 | 508541 | 508769 |
| 7 One income, new design | One income, regular | 509025 | 509251 | 509558 |
| 7 One income, new design | One income, choosing a basket | 509893 | 510056 | 510300 |

- Income sits first in the Plan group of the menu. Budget and Baskets have a Plan income button in the title row (Income on mobile). On mobile, Home has an Income shortcut next to Budget. The bottom bar does not change (James, 22 December).
- Opening an income from Baskets opens this same income page (James, 22 December).
- All sources are one list with small tabs (a drop-down on mobile): All, Monthly, One-time, Investments, Loans. Each income shows a ring with the percentage that came in, a status in words, and how often it comes.
- **Planned against spent** (James, 22 December): one income shows what it was planned to pay for, with planned and spent on the same row and the difference in words: 5 000 more, 7 000 less, As planned, Not paid yet. Everything paid from it outside the plan is under Unplanned. On web and tablet the two lists sit side by side; on mobile a drop-down switches between them. Every payment that came in opens from the chart ("All 20 payments").
- **Money that might come in** (James, 22 December): a loan can be planned before it arrives, with what it would pay for. It is a forecast. It never counts in Money you expect, Already in or Given a plan, and its items are marked as waiting. The note on the month says what the month would be if it comes.
- **When it arrives:** record it as planned, or with a different amount, more or less. It counts as income in the month it arrives, and the debt is created for the amount that arrived. If it is less, the plan is fitted to it and what is short shows on the basket. If it is more, the extra goes to Not planned yet (no screen of its own).
- **If it does not come:** Coming later moves the date. Not coming records no income and no debt, and asks whether its items stay (not paid for yet) or leave the basket.
- Investment returns are listed with the other income. In the sample data, 73 000 of December returns has no plan and stays outside the 400 000 until it is planned.
- **Payments find their plan** (James, 22 December 2026): a debt repayment recorded anywhere links itself to the repayment planned for that debt in the same month, and so to the income it was planned from. A part payment counts too, and the plan stays open until the rest is paid.
- **Payments that missed their plan:** an income page and a basket item show a recorded payment that looks like an unpaid item, with Link to this plan. Several can be checked together, none ticked at first. Any payment can be linked by hand, or from its own page with Change what it paid for. Nothing links until the person confirms it, and Undo puts it back. Amounts, days and wallets never change.
- **Transaction history** is always on an income's page: every time the money came in, newest first.
- **Investment days:** returns can come every weekday (Monday to Friday) as well as daily, weekly, monthly and the rest. Turning an income into an investment asks when the first payment was due, matches what is recorded, and asks about the rest: still owed, received, or missed. Late returns on an investment asks the same later. Received ones can be marked as already in the wallets, so no balance moves twice.
- These four have no frame in the design file yet.
- **One income, new design (section 7), approved by James and built on 22 December 2026.** It replaces the "One income" frames of section 2 and those of planned against unplanned. A loan's own page (Debts) has the same Planned and spent block, between Coming up and Repayments. The card says what came in. Planned and spent follows Dreda's definitions, each figure once: planned, spent, left to spend (item by item, planned less spent) and not planned, with a ring for how much of the plan is spent. Items are grouped by basket with what was spent of what was planned; Unplanned is the last group, only when there is something in it. One small drop-down picks a basket. Then Transaction history.
- Sample figures: Shop sales 200 000, 170 000, 166 000, 222 000 and 90 000 so far (August to December), 848 000 in 20 payments; its 150 000 plan is Food 76 000, Transport 36 000 and Monthly bills 38 000, 84 000 spent, and 6 000 spent outside the plan. Rent from tenant's 34 000 is Monthly bills 16 000 and One-time 18 000. School fees loan: 100 000 planned, 95 000 spent. Rent turned into an investment: 1 200 000 put in on Mon 5 Jan 2026, 440 000 back (37%).
- Sample forecast: Loan from Njangi group, 150 000, likely, Fri 8 Jan 2027, 30 000 a month back from February. It would pay for 150 000 of Holiday trip: Flight ticket 95 000, Hotel 40 000, Travel insurance 10 000, Taxi 5 000. The different amount shown is 120 000. January expects 400 000 without it, 379 000 planned.
