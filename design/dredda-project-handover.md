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
- Entry happens on one page (19 December 2026): a banner sums up the entry and opens a panel to change the type and details; the amount sits in the centre. Mobile and tablet use a number pad; desktop types the amount.
- For an expense: choose basket, item and wallet. The category fills in from the item. If it was not planned, the user picks a category instead.
- Templates hold repeating transactions.
- A transfer can have a charge, recorded as its cost. Wallets shown in a transfer carry no balance and no "From" or "To" tags.
- Rows show item, description, basket, category, and planned or unplanned on the left; amount, date and time on the right.
- On mobile, only the colour of the arrow circle shows planned or unplanned. Web writes it out.

### Baskets
- **Baskets and Budget are two layers.** The Baskets page is an overview of every basket and is never limited to one month. Only the Budget page is tied to a month.
- On the Baskets page, each basket shows a short summary: what it needs this month and what comes next, such as "Nothing this month, 60 000 in 5 months". To see one month, people filter the list or open a basket.
- A basket is a plan. It is **income** (a lump sum or bit by bit), **expense** (one-time or recurring) or **savings** (into a savings wallet).
- A basket holds items. Each item has a category, a due date and a wallet.
- Every expense sits in a basket. Each month has its own **one-time basket** for that month's extra expenses.
- A basket can be shared or printed like a receipt, and the user chooses what it shows.

### Investments (19 December 2026)
- An investment is money put into something that should pay back: a business, a bond, a scheme. It mirrors a debt you are owed, and sits under **Track**, next to Debts.
- Each one has a name, who runs it, the amount put in, the wallet it came from, a start date, an optional end date, and an optional date the capital comes back (for bonds).
- Expected returns have a cadence (every day, week, month or year) and are either a **fixed amount** or a **percentage of what was put in**. Returns land in a chosen wallet, and show in the Payments calendar.
- A return is recorded against its investment, either from the investment or as an income in a new entry ("Basket or investment"). A late return shows as overdue, like a debt payment.
- **Recovered** is returns received divided by everything put in. **Still to recover** is what is put in minus returns. After that point every return is profit.
- **Reinvesting** happens later, from the wallet: returns sitting in a wallet are moved back into the investment and count as more money put in. There is no reinvesting while recording a return.
- **Add more money** puts fresh money in from a wallet. Closing asks how it ended: money taken out, a share sold, or a failure (what did not come back is a loss).
- **What is in a wallet:** every wallet shows its money by where it came from: free money (income and transfers in), returns from each investment and savings. Spending uses free money first, then returns. Savings are never touched unless the user chooses.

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
| Web | A navigation drawer on the left (20 December 2026), 256 wide, open by default and collapsible to a 72 wide icon rail. Top to bottom: logo and collapse button, Add entry, Search (Ctrl K), Home, then Track, Plan and Review groups, with Settings and the profile (Ama) at the bottom. The top nav bar and its hover menus are gone |
| Tablet | A 64 wide icon rail on the left: menu, Add entry, Search, the page icons, Settings and the profile. The menu button slides the full drawer over the page |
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
- **Filter and sort work like Notion's on every list** (18 December 2026): one Filter and one Sort button, active ones shown as chips with Add filter and Clear, choose a field, then its condition or values; dates use quick choices or a calendar range. The pattern is on the Components page as `Pattern/Filter and sort`. Use the same **Filter** button everywhere. Avoid tabs. If you must use them, put no numbers in them.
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
- **Dredda cards (19 December):** label at the top, the amount, then the note (such as "Across 2 debts") just under the amount, then the line and the chip rows. The mixed debts card is labelled "Total Debt", as James set it.
- Keep it simple, but never bare. Do not ask people for data the app already has.

### Wallet cards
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

**Prototype links.** The main paths through wallets, baskets, budget and forms were linked for preview as they were built. The Login page has no links. These were left unlinked: the month on the Shop sales and One-time baskets (the pop-up is drawn for Monthly bills), filters, cash flow periods, Undo, "See all" in wallet history and "Coming up", "Ways to make it fit", and the wallet selectors on income, savings and transfer.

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

### Landing (page 343068)
A public page that explains Dredda and installs it. Dredda will be built with Expo and shipped as an installable web app (PWA). Rebuilt on 20 December 2026 in the style of monzo.com: a full-bleed photo hero with white type, short warm benefit-led headlines, photo cards, alternating feature rows with app screens, plain fine print. No video; images and light motion only.

| Section | Screen | Mobile | Tablet | Desktop |
|---|---|---|---|---|
| 1 Landing page | Landing page | 343071 | 344772 | 346482 |
| 2 Installing | Install Dredda (Chrome, Edge, Android) | 348198 | 349914 | 351639 |
| 2 Installing | Add to Home Screen (Safari; Add to Dock on a Mac) | 353368 | 355089 | 356819 |
| 2 Installing | Installed (button reads Open Dredda) | 358553 | 360256 | 361968 |
| 3 Install set-up | App icon and install set-up | | | 363686 |
| 4 Scroll reveals and micro-interactions | Motion | | | 363781 |

- Order: hero ("Big plans start small.", Install Dredda, three plain badges); six photo cards (wallets, baskets, budget, debts, investments, forecast); five feature rows with phone screens (money to move, unplanned spending, payments calendar, forecast, balance checks); wallet types; three set-up steps; four control points; who it is for; install steps; questions as an accordion; red closing band; black footer with the line that Dredda is a planner, not a bank.
- Desktop content is 1200 wide, centred. The header sits on the hero photo in white.
- Motion (frame 363781): sections fade up 24 px over 450 ms when a fifth is on screen, cards 80 ms apart, feature-row phones slide in from their side, the hero photo settles from 106%, the header turns solid once the hero scrolls away, cards lift on hover, buttons press to 97%, questions open over 250 ms. Reduced motion leaves a plain fade.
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
- **New entry look (19 Dec).** The page is a very soft ivory (`bg/ivory`, #FAF9F6, a new variable) and everything you can tap is a white surface with a soft shadow: no borders and no grey. Choices open with a small arrow pointing up and right instead of a drop-down chevron. The chosen type is solid burgundy. Laid out like the Send Money reference: back button, centred title and templates button; a summary card (type and a one-line summary, with a Change link that opens the details panel); one white card with the amount, a dotted line and "Add a note..."; the number pad with white keys; Save. Wallets, date and time live in the details panel.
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
