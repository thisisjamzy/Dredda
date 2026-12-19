# Dreda redesign: hand-off notes for the build

Source of truth: `Design-System/Dreda.figcraft` (one page per app section under the `- Screens` divider: Entry, Home, Transactions, Budget and baskets, Payments, Wallets and reconcile, Debt, Insights, Settings and data, Time). Tokens: `Design-System/tokens.css` and `tokens.tailwind.css`. Rebuild tokens with `build_tokens.py`; check colours with `check_contrast.py`.

## 1. Scope rules (read first)

Build only UI for features the app already has. Do not add business logic, Firebase config or API routes for anything below marked "not in scope".

| Feature | Status | What to build |
|---|---|---|
| Sign in with email and password | Exists | Login screen as designed (phone, tablet, web) |
| Forgot password | Exists in Firebase only as `sendPasswordResetEmail` | "Forgot password?" sits in the password label row and opens the Reset your password screen (email + Send reset link). On success show the Check your email state (tip about spam, Back to sign in, Resend with a 45 second cooldown). The new password itself is set on Firebase's own reset page, so do not build a new-password screen |
| PIN unlock | Exists | Restyle only |
| Request access (invite only) | No backend | A text link under the Sign in button. It opens an information sheet or a `mailto:`. No form submission, no new collection |
| Sign up (self-service) | Not in scope | Do not build |
| Continue with Google or Apple | Not in scope | Do not build. Removed from the designs on purpose |

## 2. Dashboard cards and where they link

Every dashboard card carries the same `Link button` (round arrow, top right). The whole card header is the tap target.

| Card | Goes to |
|---|---|
| Balance card | `/wallets` (total across wallets) |
| Unaccounted for row, "Review" | `/settings/reconciliation` |
| Safe to spend strip | `/budget` |
| Money in, Money out, Saved this month (web KPI tiles) | `/statistics` with the matching filter |
| Wallet card | `/wallets/[wallet]` |
| Add wallet slot | wallet create form |
| Money in and out chart | `/statistics` |
| Where your money went (top 5) | `/statistics`; a category row goes to `/categories/[category]` |
| November budget | `/budget`; a category row goes to `/budget/category/[categoryId]` |
| Recent activity | `/transactions`; a row goes to `/transactions/[id]` |
| Upcoming bills (web) | `/payments` |
| Ready to pay (web sidebar) | `/budget/ready` |

## 3. Components to build once and reuse

| Figcraft component | Notes |
|---|---|
| Button (Primary, Secondary) | 56 high on phone, radius full |
| Field | Label above, 52 high input, `bg/sunken`, radius 14 |
| Password field (Visible = Off, On) | Label row with "Forgot password?" on the right. Eye button inside the input toggles between masked dots (eye icon) and plain text (eye-off icon, tinted button). Use on sign in |
| Form row | Grouped "stacked" form: icon tile, small label, value, chevron. Rows sit in a white card with hairline dividers. Tapping opens the matching picker sheet |
| Type selector | Expense, Income, Transfer, Savings with direction arrows. Drives the form and the Save button label |
| Keypad | Amount entry on phone, includes a `000` key for XAF |
| Date picker | The only date input in the app. Bottom sheet on phone, popover on web. Quick picks (Today, Yesterday, 2 days ago), Monday-first month grid |
| Time picker | The only time input in the app. Hour and minute wheel, 24-hour, quick picks (Now and common times) |
| Chip, Switch | Filter chips and toggles |
| Transaction row (Type = Expense, Income, Transfer, Savings) | Shows a direction arrow, never a category icon: Expense arrow up-right, Income arrow down-left, Transfer left-right, Savings arrow down to line. Tile and arrow use the `money/*` colours; only Income and Savings amounts are coloured |
| Wallet card (Tone = Purple, Lime, Ink, Lilac) | Portrait, 232 x 360. Type, name, wallet number, Available (large), Required, logo. Same card on phone, tablet and web |
| Link button | 32 round arrow used on every card header |
| Bottom bar (Mode = Money, Time) | Phone only. The floating lime button switches mode (clock = go to Time, wallet = go to Money). Adding a transaction lives in the dashboard's Add shortcut |

Replace these existing pieces with the two pickers above: `HeroDatePicker`, `MonthPicker`, `DateDropdown`, `react-datepicker`, `timepicker-ui`, `CardForm/TimeWheel`, `WindowPicker`.

## 4. Colour rules

- Use semantic tokens only (`color/bg/*`, `color/text/*`, `color/money/*`, `color/data/*`, `color/card/*`); never raw hex.
- Cash flow charts use `color/data/inflow` (purple) and `color/data/outflow` (light purple), not green and red.
- Category charts use `color/data/categorical/1` to `5`, plus `color/data/plan` for "Everything else".
- Status colours (`status/*`) are for warnings and states only (over budget, overdue, unaccounted).

## 5. Screens designed so far

Phone: Login, Forgot password (form and email sent), Dashboard, Add transaction (plus date and time picker states), Transactions, Wallet detail, Budget, Today (Time mode). Tablet: Login. Web: Login, Forgot password (form and email sent), Dashboard, Transactions.

Added components: `Budget line` (name, flow subtype, due and wallet; spent of planned; progress bar; status pill: Paid, Due, left, over) and `Task row` (round checkbox, title, area, duration and time, priority pill using `priority/*`).

Web dashboard overview: balance card plus a 2 x 2 grid of KPI tiles (Money in, Money out, Transfers, Saved this month). Each tile has an icon, a link, the figure, a comparison line and an 8-week mini trend (`data/outflow` bars, current week in `data/inflow`). Transfers shows the month's total moved between the user's own wallets and how many moves; it is never counted as spending.

## 6. Data views (replaces the Notion-style Database widget)

Figcraft page "Data kit". One system for every list on web, tablet and phone. Build these as shared components and retire `widgets/Database` (TableView, CardsView, ListView, BoardView, SidePeek, PropertiesBlock, ViewMenus) and `widgets/ListQuery` UI. Keep the existing `shared/listQuery/engine.ts` logic: the components only change how filters, sorts and groups are shown and edited.

| Component | Use |
|---|---|
| `Data toolbar` | Top of every list. Left: `View tab` set (Table, Board, Cards, List, Calendar, plus add view). Right: `Search field`, `Toolbar button` (Filter, Sort, Group, Properties; State=Applied shows a count badge), primary New. Second row: active `Filter chip`s, `Add filter chip`, Clear all, and a result summary ("48 results · Sorted by Date · Grouped by Week") |
| `Table/Header`, `Table/Row`, `Table/Group header`, `Table/Calc row` | Table view. Row: checkbox, name cell (type arrow badge + title + subtitle), category tag, wallet, date, amount (mono, right aligned), row menu. Group header: chevron, label, count, group total. Calc row: count and sum. Selected row uses `color/bg/selected` |
| `Filter builder` | Advanced filter popover. `Filter rule` = connector (Where / and / or) + field `Select` + operator `Select` + value `Select` + remove. Nested AND/OR groups sit in a tinted box with their own Add rule. Footer: Add rule, Add group |
| `Sort menu` | `Sort rule` rows with drag handle (priority order), field, direction (Newest first, Largest first), remove; Add sort |
| `Group menu` | Group by, group order, Hide empty groups, Show totals in group headers |
| `Properties menu` | Show, hide and reorder columns (`Property toggle row`: drag handle, type icon, name, eye) |
| `Board column` + `Board card` | Board view (for example budget lines by status). Column header: status dot, name, count, total |
| `Gallery card` | Cards view (baskets, wallets, projects): cover, title, subtitle, progress, figures |
| `Side peek` + `Property row` | Record preview from any list, on the right. Bar: open full page, dock, more, close. Hero: type badge, title, amount. Property rows, then Edit and Duplicate, then Activity |
| `Empty state` | Icon, title, hint, Clear filters |
| `Filter sheet / Phone` | Phone version of filter, sort and group: type and date chips, wallet, amount range, sort by, group by, link to Advanced rules (opens the same rule builder full screen), "Show N results" |

Screens using it: `Transactions / Web`, `Transactions / Web / Peek open`, `Transactions / Web / Filter open`, `Transactions / Phone / Filter sheet`.

## 7. Web drawer (sidebar) and dashboard analytics (13 November 2026)

**Drawer** (`Sidebar / Web`, State = Expanded 260 wide, Collapsed 72 wide). Same pages and lucide icons as `shared/config/pageTree.ts`, regrouped:
- Home (`Home`)
- Budgeting: Budget (`Wallet`), Baskets (`LayoutGrid`), Priorities (`ListOrdered`), Payments (`CalendarDays`), Plan and forecast (`TrendingUp`)
- Tracking: Transactions (`ArrowLeftRight`), Wallets (`WalletCards`), Insights (`PieChart`), Debt (`HandCoins`)
- Not in the drawer any more: Search and Notifications (both live in the page top bar: search field with Cmd K, bell with count), Ready to pay as a row, Add transaction (it is the primary button in the top bar).
- Footer, top to bottom: Ready to pay card (`BadgeCheck`, "195,000 due this week", count badge; links to `/budget/ready`), sync line, mode dropdown, Settings, profile.
- Mode dropdown: shows the current mode (Money, lime tile with `Wallet`; Time uses `Clock`) with `ChevronsUpDown`. Opens `Mode menu` (Money: wallets, budget and spending; Time: tasks, projects and calendar; tick on the current one).
- Drawer toggle: top right of the header (`ChevronsLeft` when open, `PanelLeft` when collapsed). Collapsed shows icons only, a divider between the two groups, the Ready to pay icon with a dot, and the mode tile.
- `Nav item` (State = Default, Active) is the shared row.

**Cash flow card.** Paired columns per period in the existing shades (`color/data/inflow` income, `color/data/outflow` expenses). No money in or money out total boxes. Week = last 30 days grouped by week; Month = last 6 months grouped by month. Small legend; hovering a pair shows that period's net. Never full width: it sits beside the Spending card.

**Spending card.** A donut of this month's expense transactions by category (top 5 plus Everything else, `color/data/categorical/1` to `5` and `color/data/plan`). Centre: spent so far, "of [budget]" and percent of budget. Below: change against last month at the same point in the month, one insight chip (category with the biggest change), then the category list with share and amount. No progress bars.

**Income card.** This month's income transactions against expected income (planned income lines). Received, "of [expected] expected" and percent with a bar; change against last month; chip for the next expected payment; rows per income subtype (Earned, Other income, Debt financing) with received / expected, percent and bar.

Dashboard layout (web): top bar (greeting, search, month, bell, Add transaction); overview; wallets; cash flow beside Spending; Income beside the month's budget; recent activity beside upcoming bills.

## 8. Payments views, item panel, reallocate and forms (13 November 2026)

**Payments is one page with three views** (`Payments / Web / Upcoming`, `Ready to pay`, `Priorities`; same three on phone). All three use the `Payment row` component, which now has three boolean properties:

| Property | Default | Used by |
|---|---|---|
| `Selectable` | on | Ready to pay (tick box) |
| `Pay action` | off | Upcoming (Pay button at the end of the row) |
| `Reorderable` | off | Priorities (drag handle and rank number at the start) |

- **Upcoming**: open payments in date order, grouped Overdue, This week, Later in the month, Next month. Only items of kind Payment appear (allowances and transfers never do). Pay opens Add transaction with the item and wallet filled in and the amount due suggested; it never records anything by itself. On phone the whole row is the tap target.
- **Priorities**: the saved order in which money received is given to payments. Groups: Covered by money received, Partly covered ("9,400 of 18,500"), Not covered yet. Dragging a row changes the order; on phone, hold and drag. The coverage text uses `status/success`, `status/warning` and `status/danger` foreground colours.
- The old `/budget/ready` and Priorities pages become views of `/payments`.

**Item panel** (`Basket / Web / Item panel`, `Basket / Phone / Item`). Reuses `Side peek` and `Property row`: kind badge, name, "spent of planned", Add expense and Edit item, properties (wallet, category, period or due date, basket, this month's payments, left), then the month's payments. When an item is under plan a "left over" callout offers Reallocate; when it is over plan the same slot offers Cover or justify. Replaces the Planning item page.

**Reallocate** (`Basket / Web / Reallocate`, `Basket / Phone / Reallocate`). Same panel layout as Cover or justify, opposite direction: amount left, move to budgets that need it (amount field per budget), what happens to the rest (carry over to the same item next month, and so on), whether the item is finished for the month, why money was left, note. The footer shows how much of the leftover has been allocated; Confirm is enabled when all of it has. Side panel on web, bottom sheet on phone. Replaces `/budget/reallocate`.

**Forms** (`New basket / Phone`, `New item / Phone`, `Budget / Web / New basket`, `Basket / Web / New item`). Both use the stacked form from Add transaction (`Form row`, `Type selector`, toggle row, sticky primary button). On web the same form sits in a 440 wide side panel over the page it was opened from.
- New basket: type (Expense, Income, Transfer, Savings), name, usual wallet, category, kind of expense (fixed or variable), starts, repeats (basket cadence), need and priority, carry leftover into next month. No amount: a basket's planned total is the sum of its items.
- New item: kind selector (Payment, Allowance, Set aside), amount, name, pay from, category, basket, due (payments only), repeats (defaults to the basket's cadence), need and priority, show in Ready to pay.

Sample data in these screens is illustrative. The November payments add up to the 304,700 "Still to pay" figure; December rent is listed separately.

## 9. Workflows, receipt and Ready to pay states (13 November 2026, evening)

Step-by-step workflows now live in `Design-System/WORKFLOWS.md` (W1 to W15), each marked Designed, Partly or Not designed. Build from the workflow, not only from the screen.

New frames and components:
- `Payments / Web / Ready to pay / Recorded`: state after Confirm. Success banner, tiles updated, only the waiting group left, `Toast / Undo` ("3 payments recorded", Undo with a 10 second countdown). Undo deletes every payment the confirm created.
- `Payments / Web / Ready to pay / Amount changed`: a line whose amount differs from the plan is flagged in `status/warning` and the banner asks the user to check it.
- `Receipt / 80 mm` (component; boolean properties `Adjustments`, `Notes`, `QR code`): the printable basket receipt.
- `Basket / Web / Print or share` (dialog) and `Basket / Phone / Print or share` (bottom sheet): preview plus Month, Paper, four switches, then Share, Export as PDF and Print. Keeps the options of the existing print or export sheet and adds Share.
- `Menu / Basket` (component): the basket "..." menu, which is where Print or share lives.

Not yet designed (see WORKFLOWS.md): reconcile, debt, settings, import, insights, item and row menus, and all of Time mode except Today on phone.

## 10. Click map (13 November 2026, night)

`Design-System/CLICK-MAP.md` lists every clickable element in the designs with where it goes and whether that destination is designed (OK, Action, Partly, Missing). It is generated from the Figcraft file with `audit/click_inventory.py` (659 clickable elements on 47 frames at the time of writing) and classified by hand. Rule for the build: do not ship a control whose row is Missing; either the destination is designed first or the control is left out of that release. Section F of the click map is the order for closing the gaps, starting with the shared pickers and menus.

## 11. Money side: the missing screens (13 November 2026, night)

New screens, web unless marked phone (all now live on their section page):

| Screen | Frame | Notes |
|---|---|---|
| Wallets | `Wallets / Web` | Four tiles (total, usable for the plan, unaccounted for, frozen), the wallet cards, Add wallet |
| New wallet | `New wallet / Phone` | Type, starting balance, name, number, card colour, charges, balance date, usable for the plan |
| Reconcile | `Reconcile / Web / Check balances`, `/ History`, `/ Explained so far` | Type what each wallet really holds; the gap becomes unaccounted money. History can revert a check. Explained so far lists what has been recorded against the gap and can clear the rest |
| Baskets | `Baskets / Web` | All baskets, all time: planned each month, spent all time, item count, cadence |
| Debt | `Debt / Web` | You owe, owed to you, due this month, paid this year; repayments appear in Payments |
| Insights | `Insights / Web` | Four views: This month, Trends, Position, Unplanned and untracked |
| Settings | `Settings / Web` | Dialog: Account, Money, Time, Data, About; My profile shown |
| Import | `Settings / Web / Import review` | Step 1 to 4, then new rows, duplicates skipped and rows that cannot be imported with the reason |
| Add transaction on web | `Transactions / Web / Add transaction` | The phone form as a 440 side panel |
| Edit transaction | `Edit transaction / Phone` | Same form, prefilled, with Delete |
| Income, Transfer, Savings | `Add transaction / Phone / Income`, `/ Transfer`, `/ Savings` | The other three flow types, each with its own fields and Save label |
| Wallet and item pickers | `Add transaction / Phone / Pick wallet`, `/ Pick budget item` | Both use the new `Picker sheet` component |
| Wallet dropdown open | `Payments / Web / Ready to pay / Wallet menu open` | Uses the new `Select menu` component |
| Budget as a PDF | `Budget / Web / Print or share` | Uses the new `Receipt / Budget A4` component |

New components: `Picker sheet`, `Select menu`, `Receipt / Budget A4`.

### Sharing a budget or a basket as a PDF

Two levels, the same dialog pattern and the same three actions (Share, Export as PDF, Print):
- **One basket**: basket "..." menu, Print or share. Paper includes an 80 mm receipt (`Receipt / 80 mm`), A5 and A4. Switches: adjustments, notes, QR code, group items by status.
- **The whole month**: Budget page, Print or share. Paper A4 (`Receipt / Budget A4`): header, the month's four figures, every expense basket with planned, spent, left and status, a total row, then savings, transfers and unplanned spending, and a QR code. Switches: savings, transfers and unplanned spending; notes on each basket; QR code; hide amounts and show only status, for sharing with someone who should see the shape but not the figures.
Share hands the PDF to the system share sheet, so the budget can go to someone over any app.

### Insights, grounded in the data

The app stores transactions (amount, date, category, wallet, basket, item, flow type and subtype, charges, unplanned flag), budgetMonths, buckets and lineItems, reconciliations, overspendJustifications, paymentQueue, debts and repayments, statsMonthly. The four views only use those:
- **This month**: money in against expected, money out, unplanned, untracked; money in and out by week; where your money went; income by source; plan against actual.
- **Trends**: the same figures over time, by month and by year.
- **Position**: savings, debts, net worth and the forecast.
- **Unplanned and untracked**: unplanned spending with its reason and avoidability, and the reconciliation record.
Anything the app does not store is not designed. Figures in the frames are sample data that add up across the money screens.

Click map: `CLICK-MAP.md` section G lists what is still Missing after this pass.

## 12. Phone versions of the money screens (13 November 2026, late)

Phone held 38 frames against 32 on web at this point. Added in this pass:

| Frame | Notes |
|---|---|
| `Wallets / Phone` | Total, usable for the plan, frozen, unaccounted with Reconcile; wallet cards; last checked line |
| `Reconcile / Phone` | Check balances with the three tabs; each wallet shows what the app expects and what it really holds; running gap in the footer |
| `Baskets / Phone` | All time: planned each month, spent all time, archived count; baskets grouped expense, then income, savings and transfers |
| `Debt / Phone` | You owe and owed to you, grouped, with next repayment and status |
| `Insights / Phone` | Money in, out, unplanned, untracked; money in and out by week; where your money went; plan against actual |
| `Settings / Phone` | Profile card, then Account, Money and Time, Data, Sign out |
| `Settings / Phone / Import review` | The same import step as web, as a phone page |
| `Budget / Phone / Print or share` | The budget as an A4 PDF from the phone, same switches as web |
| `Payments / Phone / Ready to pay / Recorded` | After Confirm: success banner, what is left waiting, Undo with the countdown |

Only three frames remain web-only, all of them secondary states: `Payments / Web / Ready to pay / Amount changed`, `Reconcile / Web / History` and `Reconcile / Web / Explained so far`. On phone the Reconcile tabs are drawn but only the Check balances view is filled in.

## 13. States (14 November 2026)

Every flow that writes something now has an ending, and the common failures are drawn. Dark mode is deliberately left for later.

**Confirmations and endings**
| Frame | What it shows |
|---|---|
| `Basket / Web / Cover done` | The item reads "Over, justified"; a toast names where the money came from, with Undo |
| `Basket / Web / Reallocate done` | The item reads "Reallocated"; the toast names where it went, with Undo |
| `Basket / Web / Close for month` | The month in figures, what to do about the shortfall, how it went, then Close basket |
| `Basket / Web / Closed` | Closed banner, figures locked, Reopen November |
| `Basket / Web / New and empty` | A basket with no items and one clear next step |
| `Add transaction / Phone / Saved` | What was recorded, Done, Add another, Undo |
| `Settings / Web / Import done` | Imported, skipped and not-imported counts, where the rows went, undo the batch |

**Failures and blocks**
| Frame | What it shows |
|---|---|
| `Transactions / Web / Delete confirm` | The new `Dialog / Confirm` component: what will happen, Keep it or Delete |
| `Add transaction / Phone / Wallet frozen` | Frozen wallet rejected, Save disabled, pick another wallet |
| `Add transaction / Phone / Not enough entered` | Amount and category flagged, Save disabled |
| `Dashboard / Web / Offline` | Banner, and the drawer line reads "Offline, 3 changes waiting" |
| `Payments / Phone / Ready to pay / Nothing covered` | No income yet, so nothing is covered; everything waits |

**Empty, open and overlay states**
| Frame | What it shows |
|---|---|
| `Transactions / Web / Empty` | Nothing recorded yet, with the first action |
| `Basket / Web / Menu open` | The `Menu / Basket` component shown in place |
| `Search / Web` | Cmd K results grouped by what they are |
| `Notifications / Web` | The panel with the four kinds the app sends |
| `Transactions / Web / Selection` | Rows ticked, with the bulk action bar |
| `Dashboard / Web / Month picker` | The month grid, and what changing it affects |
| `Payments / Phone / Ready to pay / Amount changed`, `Reconcile / Phone / History`, `Reconcile / Phone / Explained` | The phone versions that were web-only |

New components: `Dialog / Confirm`.

The file now holds 45 phone frames and 46 web frames, with no two frames sitting on top of each other.

Still not designed, on purpose: dark mode, compact density, tablet beyond Login and Transactions, the Board, Cards and Calendar data views, onboarding, PIN unlock, the request-access sheet, loading skeletons, and the profile and mode menus shown open.

## 14. One page per section (14 November 2026)

The three platform pages (Phone screens, Tablet screens, Web screens) and the scratch `newPage` are gone. Every screen now sits on the page for its part of the app, so a section can be reviewed in one place with the web and phone versions side by side.

Page order in the file: Cover, `- Foundations` (Colour, Typography, Spacing/radius/elevation, Layout), `- Build` (Components, Data kit, Charts), `- Screens` and then the ten section pages, then Flows and Archive.

| Page | Frames | Web | Tablet | Phone |
| --- | --- | --- | --- | --- |
| Entry | 7 | 3 | 1 | 3 |
| Home | 6 | 5 | – | 1 |
| Transactions | 26 | 8 | 2 | 14 (+2 data-view frames) |
| Budget and baskets | 25 | 15 | – | 10 |
| Payments | 12 | 6 | – | 6 |
| Wallets and reconcile | 10 | 4 | – | 6 |
| Debt | 2 | 1 | – | 1 |
| Insights | 2 | 1 | – | 1 |
| Settings and data | 5 | 3 | – | 2 |
| Time | 1 | – | – | 1 |

96 screen frames in total, with no two frames sitting on top of each other.

Layout on every section page, so the eye lands in the same place each time:

- web row at y = 0, frames stepping 1540 px across
- tablet row at y = 2800, stepping 1340 px
- phone row below the rows above it (y = 5600 where there is a tablet row, otherwise y = 2800), stepping 500 px

Reading left to right along a row follows the flow: the default state first, then the states it branches into (menus open, selection, confirm, failure, done).

Where older notes in this document say "the Web screens page" or "the Phone screens page", read it as the web or phone row of the relevant section page. `audit/click_inventory.py` and `audit/page_plan.json` still regenerate against the current file.

## 15. Landing page and sign up (14 November 2026)

A new `Landing` page sits first under `- Screens`, before Entry, because this is the front door: a visitor can ask for an invite, save the app to their home screen, or carry on to sign up with a code they already have. 12 frames, web row at y = 0 and phone row at y = 2800.

### Web row

| Frame | What it shows |
| --- | --- |
| `Landing / Web` | The whole page, 1440 x 2176: top bar, hero, What you get (three cards), How it works (three steps), install strip, the invite form, footer |
| `Landing / Web / Request invite` | The invite form as a dialog over the dimmed page, for the top bar and hero buttons |
| `Landing / Web / Invite requested` | Success dialog with the queue position, and a second action to save the app |
| `Landing / Web / Already on the list` | The email has asked before: when it asked, where it sits in the queue, and a way out to Sign in |
| `Landing / Web / Save to home screen` | Install dialog, split into this computer and your phone (QR) |
| `Sign up / Web` | Invite code, email and password, on the Login split layout |

### Phone row

| Frame | What it shows |
| --- | --- |
| `Landing / Phone` | The whole page, 390 x 1902, with a live-looking preview card (safe to spend, three basket lines) in place of the web wallet fan |
| `Landing / Phone / Request invite` | Bottom sheet with the three fields and the consent switch |
| `Landing / Phone / Invite requested` | Confirmation sheet, Save to home screen first and Done second |
| `Landing / Phone / Add to home screen` | Sheet with iPhone and Android chips and the three Safari steps, iPhone selected |
| `Landing / Phone / On the home screen` | Confirmation, with Open Dreda |
| `Sign up / Phone` | Invite code, email and password on the Login phone sheet |

### Decisions behind it

- **Invite only.** Nothing on the page creates an account on its own. The two routes are Request an invite (collects email, name and what the person wants to sort out) and I have an invite code, which goes to Sign up.
- **Sign up needs the code.** Both sign-up frames put `Invite code` above Email, so a person without one cannot get halfway through and stall. The Login screens already pointed at "Request access"; that link now has somewhere to land.
- **Install is an offer, not a wall.** The install strip and the Save to home screen step both appear after the invite request too, since that is the moment the person is willing.
- **Copy carries the product.** Baskets, the payment queue and Time mode are named as they are in the app, so the words on the landing page match the words a new user then meets.
- **Three sections, not ten.** What you get, How it works, and the form. Everything else (pricing, testimonials, a blog) is absent on purpose while the product is invite only.

### Still open on this page

Tablet, dark mode, the Android steps shown selected, a filled-in form with validation errors on single fields, and the email that goes out when an invite is granted.

## 16. Insights, rebuilt as an answer page (14 November 2026)

The built Insights page carried about fifteen charts and seven KPI tiles on one scroll. Every chart was defensible; together they handed the reader the job of working out what mattered. Before redesigning, I read the numbers on the live page to find out which facts actually carry information.

### What the data says, ranked

1. **Net cash flow and the balance disagree.** Net cash flow reads +3,009,138, yet the balance is down 748,816 since 1 Jan. The reconciliation between them is 3,726,683 untracked — money that left with no record. This was a caption under a waterfall chart; it is the most important fact on the page.
2. **The plan is barely in use.** Unplanned spending is 11,616,442, which is 93% of all spending. "Plan adherence 80%" sits next to it and reads as reassurance, but it only measures the 71 items that were planned. The largest unplanned costs — Rents 1.9M, Refunds 1.6M, Child care 1.3M — recur monthly, so they are plannable.
3. **One wallet is the leak.** SGC Bali is 72% (2.7M) of money missing at reconciliation. Every other wallet matched at the last check.
4. **The trend turned.** Income minus spending is −47k now against +349k six periods ago; spending beat income in September and November.
5. **Debt has no plan.** 4.7M left across 7 debts, none with a payment plan, so none of it reaches the payment queue or the forecast.
6. Everything else — the sankey, the treemap, the day-of-week heatmap, the forecast table, the per-wallet reconciliation list — explains or decorates those five. None of it changes what to do next.

### The page that follows from that

`Insights / Web` (1440 x 1372) and `Insights / Phone` (390 x 1584) now open with:

- **A verdict**, in a sentence: "You are 748,816 down this year", with the explanation under it and four framing figures — income, spending, kept, untracked — the last in the danger colour.
- **Worth doing now**: three cards, each a finding, the number that proves it, and a button to the screen that fixes it. Count that wallet (reconcile), Make the baskets (budget), Set a plan (debt). The card border carries the severity.
- **One chart**: what you kept each month, bars above and below zero, because that is the only picture that answers whether it is getting better. Caption states the turn.
- **A way down**: "See the full breakdown" leads to `Insights / Web / Full breakdown` and `Insights / Phone / Full breakdown`, which are the previous designs, unchanged. Nothing was thrown away; it is one level deeper.

Rules this sets for the rest of the app: a figure gets a card only if a person could act on it; a chart earns its place by answering a question that is stated as the title; and where two figures contradict each other, the page says so in words rather than leaving the reader to spot it.

## 17. Landing page, rebuilt against the inspo folder (14 November 2026)

The references in `inspo/` share a shape: a dark saturated hero holding the nav, a pill eyebrow, oversized type with one phrase in the accent colour, two pill CTAs and a device; a trust strip; a feature grid with exactly one card inverted; alternating sections where a screen sits on a tinted blob opposite the copy; a full accent panel for the steps; a dark footer in columns. `Landing / Web` (1440 x 4022) and `Landing / Phone` (390 x 2308) now follow that shape with Dreda's own tokens — ink for the dark panel, purple for the glow, lime for the accent.

| Section | What it does |
| --- | --- |
| Hero panel | Dark, with the nav inside it, the invite-only pill, "Know what you can spend / today." (second line lime), two pill CTAs, and three plain claims: invite only, XAF first, works offline. A phone mock sits right with two floating cards over it |
| Works with | MTN MoMo, Orange Money, bank, cash, savings — the trust strip, in words rather than borrowed logos |
| What you get | Four cards, the payment queue inverted to ink and lime so the eye lands on the thing that is different about Dreda |
| Showcase 1 | Phone mock on a brand blob, opposite the baskets argument and three checked points, one of which is the printable basket receipt |
| Showcase 2 | A real Ready-to-pay card built from `Payment row`, opposite the queue argument |
| Three steps | Full lime panel, a dark balance card on the left, the three steps on the right |
| Request an invite | The form, unchanged in behaviour |
| Footer | Dark, three link columns, beta line |

A `Mock / Phone` component now lives on the Components page: a phone bezel holding a real Dreda screen (balance, four quick actions, two basket lines). The landing uses it twice; it keeps the marketing pages honest, since changing the design system changes the screenshot.

The eight state frames were rebuilt on the new page: the dialogs and sheets were carried across unchanged, so `Request invite`, `Invite requested`, `Already on the list`, `Save to home screen`, and the four phone sheets all sit over the new hero.

## 18. Wallet detail on web, and where the breakdown button goes (14 November 2026)

### Where "See the full breakdown" goes

It goes to `Insights / Web / Full breakdown`, on the same Insights page, one frame to the right. That frame was the earlier chart-heavy Insights design, so until now it was a destination with no door on it. It now has one: a back link to Insights, a title and a one-line statement of what the page is for, and a section nav — Cash flow, Plan and debts, Unplanned, Untracked, Forecast. The old duplicate view-tab row came out.

Two sections were added so the page can actually answer for the verdict on the first screen:

- **What unplanned spending went on** — proportional blocks, Rents 1.9M / Refunds 1.6M / Child care 1.3M / everything else, with the point stated: the first three repeat every month and are 41% of what the plan never saw.
- **Which wallet loses track** — bars by wallet, SGC Bali at 2.7M and 72%, with the rest far behind.

Still missing on that page against the built app: the day-of-week heatmap, the forecast table and the per-wallet reconciliation list. They are the least decision-changing of the set, which is why they are last.

### Wallet detail on web

`Wallet detail / Web` (1440 x 2039) joins the phone version that already existed, on the Wallets and reconcile page. It follows the built page but answers "how has this wallet been used" rather than only "what is in it":

| Block | What it holds |
| --- | --- |
| Title row | Name, type, when it was opened, how many transactions this year. Count this wallet, Add transaction, and the overflow menu |
| Four tiles | Balance (with when it was last counted), Committed this month, Free after commitments (highlighted), and Share of your money — 89% of 750,700, which explains why this wallet matters more than the others |
| Untracked alert | 2,712,480 left with no record earlier in the year, 72% of everything untracked, with the detail that the 12 Nov count matched so the gap sits in the months before. Leads to those months. This is where the Insights action card lands |
| Tabs | Overview, Transactions, Audit |
| Balance over time | The six-month line, with the rise named in the caption |
| What this wallet pays for | Moved to Leaderbag 2,115,000, House Basket, car maintenance, the rest — as shares. The note says most of what leaves is a transfer, not a purchase |
| Where its money comes from | Salary 10.5M, loans, transfers in, refunds |
| Upcoming payments | The empty state as a positive: nothing left this month, next is rent on 5 December, already set aside |
| Transactions | Toolbar, a money in / out / net summary, then the table |

The two "used for" cards are the new part. A wallet page that only shows a balance cannot tell you that this account is really a staging post for salary before it is pushed to Leaderbag — which is also why so much of it goes untracked.

Open on this screen: the Transactions and Audit tabs shown selected, and the phone version brought up to match.

## 19. Build kit (14 November 2026)

Two documents now sit beside this one and carry the redesign into the code:

- **`BUILD-KIT.md`** — the rules. What the job is (a facelift of working screens, not a
  rebuild), what must not change, the token mapping from `tokens.css` onto the app's own
  `--color-*`, `--ink-*` and `--money-*` variables, a component map from every Figcraft
  component to the code that already implements it, the five screens that actually
  change, and a definition of done.
- **`BUILD-PROMPT.md`** — one message to hand an engineer or a coding agent. It is
  written for a single sweep: decide and proceed, no approval gates, no phase two, and
  one summary at the end.

Three things the kit insists on, because they are where this kind of work usually goes
wrong:

1. **Most of the change is token values.** The app's screens already read
   `--color-*`, `--ink-*` and `--money-*`, and those already point at a guide layer.
   Repointing that layer at the design's semantic tokens does most of the visual work in
   one file pair. Screens are not search-and-replaced.
2. **Elements are pulled in, not written again.** `src/widgets` already holds the table,
   charts, forms, rows, pickers, menus, sheets, receipt and shell the design was drawn
   against, and the app deliberately has no central Button component. The kit maps each
   design component to its existing counterpart and names the only new components
   allowed: a `widgets/Marketing` set for the landing page, and two Insights shapes.
3. **The status and money colour sets are new.** The earlier style migration said no
   status colours. The new Insights and wallet pages state problems in colour as well as
   words, so the kit retires that rule and adds status, per-flow money and a categorical
   chart ramp as app variables.

Only five screens change beyond tokens: marketing, sign up, Insights, wallet detail, and
the Insights full breakdown. Everything else gets the sweep and nothing more.

## 20. Time, redesigned (14 November 2026)

### What the code already said

Before drawing anything I read the Time side of the app. Three things mattered.

**The hierarchy you described already exists.** `FirestoreSection` carries the comment *"a bucket always belongs to exactly one area"*, and `shared/firestore/buckets.ts` auto-creates one default bucket per area with a fixed id, renameable but never archivable. So **Area to Bucket to Project to Task** is real today; only the UI calls the middle layer "Section". PARA is complete too: `resources` exists, and Archive is `archived: true` in place rather than a fifth collection.

**Eight sidebar entries were doing four jobs.** Today, Focus, Calendar, Projects, Areas, Resources, Insights, Plan your time. Focus reads the same task database as Today and its Overdue and This week views are filters, not places. Plan your time is a week board that drags tasks onto days, which Today and Calendar both already do. Areas and Projects are two doors into one tree, which is why buckets were nearly unreachable: the only way to make one was an area's own "New section in this area" link.

**Two things were missing.** Archive had no home in Time at all, and stakeholders did not exist anywhere in the codebase.

### The new shape: five places, not eight

| Place | What it is for | What it absorbed |
| --- | --- | --- |
| **Today** | The day: timeline, today's tasks, what is next, who is waiting | Focus's Overdue and This week, as filters |
| **Work** | The PARA tree in one page, with Tree, Board, Timeline, Table and Calendar as views of the same thing | Areas, Projects, Focus's matrix |
| **Calendar** | Week and month, Google synced, where blocks are made | Plan your time, as its plan-the-week rail |
| **People** | Promises in both directions | New |
| **Library** | Resources and Archive together | Gives PARA's R and A a home |

Insights stays and gets the money page's verdict treatment later.

### The frames

| Frame | Notes |
| --- | --- |
| `Today / Web` | Day timeline 08:00 to 18:00 with Google events marked as such, a now line, Up next in ink with Start and Move, today's tasks split into Scheduled and Anytime, Waiting on you, and a dashed To plan rail along the bottom |
| `Calendar / Web` | Week grid with today's column tinted, blocks coloured by where they came from, and the To plan rail down the right. This is Plan your time, folded in |
| `Work / Web / Tree` | Area rows, bucket rows indented under them, project rows indented again with a progress bar. An empty area says so. The Archive row sits at the bottom of the same card |
| `Work / Web / Board` | Four columns, one of them **Waiting on someone**, which is where the stakeholder model earns its place on a board |
| `Project / Web` | Overview with a gantt across the weeks, including an undated task drawn open and a milestone diamond, plus facts, people and resources down the side |
| `Task / Web` | The panel over the board: chips for status, priority, due and estimate; properties for where it lives, scheduling, what it waits for, which person and whether money is linked; notes as real prose with a slash hint; subtasks |
| `People / Web` | Two columns: they are waiting on you, and you are waiting on them. Late promises go danger-coloured |
| `Today / Phone`, `Work / Phone` | The same arguments in one column |

### Decisions worth knowing

- **A stakeholder is not an assignee.** Nothing is assigned. A person is attached to a task or project with a direction (they wait on you, or you wait on them), a date and a reason. That is why the board's third column is "Waiting on someone" rather than a per-person swimlane.
- **One tree, many views.** Tree, Board, Timeline, Table and Calendar are tabs over the same data, not screens. Removing Focus and Plan your time is the point, not a side effect.
- **Buckets are visible.** Every area row carries "New bucket" and every bucket row carries "New project", so the middle layer stops being a thing you can only reach by accident.
- **The default bucket says what it is.** Its meta line reads "the default bucket for this area" so nobody tries to archive it.
- **Notes are prose.** A task's notes are paragraphs with a slash menu, not a comment feed.

### Open on this page

The naming collision between Money's **basket** and Time's **bucket** is unresolved and is a text change, not a structural one. Also open: Library, the Table and Calendar views of Work, Time Insights in the verdict shape, the phone task sheet, and an icon for People, which is standing in as the at-sign.

---

## 21. Time, rebuilt against your references (14 November 2026)

Section 20 described a first pass you rejected as "far off". It is kept above only for the
reasoning about the codebase, which still holds. **The frame list in section 20 is superseded by
this section.** Six frames from that pass were deleted outright.

### What changed in the brief

1. **"Bucket" is now "Folder"**, everywhere, in the design and in these documents. The Firestore
   collection is still `sections` and the per-area default is still `default-{areaId}`. This is a
   label change only.
2. **Top five projects live in the sidebar**, with a colour dot and an open-task count each, under a
   `TOP PROJECTS` heading with an `All` link.
3. **Areas, folders and projects each have an inner page.** Open an area and you see the folders in
   it, the projects in it and the tasks in it. Same one level down.
4. **Nobody is invited into Dreda.** The app has no collaborators. People are a private list you
   keep so you can see who is waiting on what, group work by person or by category, and email them.
5. **The calendar does real work**: events of any type, and scheduling links you send out.
6. **Every button that goes to a page has a page.** Every destructive action is confirmed. The task
   form carries every field a task can hold.

### The sidebar

`Sidebar / Time` (component 46830) is one component used by every Time frame.

| Block | Items |
| --- | --- |
| THE DAY | Today, Calendar, People (with a count badge) |
| THE WORK | Work, Library, Insights |
| TOP PROJECTS | five projects, each a colour dot, a name and an open-task count, plus `All` |
| Footer | a waiting-on-you card, settings, the profile row and a sync line |

### The frames, left to right on the Time page

| x | Frame | What it holds |
| --- | --- | --- |
| 0 | `Today / Web` | The day, with the new sidebar |
| 1540 | `Calendar / Web / Week` | Left rail with a mini month, my calendars, connected accounts and a scheduling-links promo. Week grid with today tinted, a now line, and typed event cards (BLOCK, MEETING, EVENT) carrying a Notionist avatar. Header: Day / Week / Month, then type filters — Everything 9, Meetings 3, Events 2, Task blocks 4, Reminders 0 |
| 3080 | `Calendar / Web / New event` | A 600-wide popover over the week. Type segmented (Task block, Meeting, Event, Reminder), title, notes, date and from/to, repeat, which calendar, a People block with a removable person chip and a dashed "+ Add someone", where, attach-to, a reminder switch, Cancel / Save event |
| 4620 | `Calendar / Web / Scheduling links` | Two live links, each with an active switch, its availability in words, the URL with Copy, and usage. Below, the create form: name, duration and buffer, seven weekday circle toggles, from/to, where it lands, what it attaches to, the confirmation message, a URL preview, Cancel / Create and copy |
| 6160 | `Work / Web` | One card per area: swatch, name, counts, progress bar, next due, Open area. Inside each card a row per folder with its projects as chips, its task count and Open folder. Tabs Tree / Table / Timeline; filters Everything 64, Active 28, Due this week 6, Waiting 2, Archived 9 |
| 7700 | `Area / Web` | Back to Work. Four stat tiles: open tasks, due this week, waiting on someone, hours blocked this week. Then **folder cards**, a **projects table** (status, progress, due, waiting-on with avatar, task count, Open), then the **next-up task list** with *Show all 21 tasks* |
| 9240 | `Folder / Web` | The same shape one level down, back link to the area, plus a **resources strip** (note, file, link, doc) |
| 10780 | `Project / Web / List` | Grouped tables — To do, Waiting on someone, Done — with the columns from your reference: task name, description, estimate, type, stakeholder, priority, and a per-group *Add task here*. Done rows grey with a filled check |
| 12320 | `Project / Web / Board` | To do, In progress, Waiting, Done. Cards carry label chips, title, description, a subtask progress bar, and a footer of avatar, note and link counts and the due date |
| 13860 | `Project / Web / Timeline` | A gantt: ten dated day columns, one bar per task with its dates, warning colour for the blocked one, green for done, and a note that dragging a bar pushes its dependents |
| 15400 | `Task / New` | The complete form, below |
| 16940 | `Task / Detail panel` | A 560-wide drawer: breadcrumb, title, status chips, Mark done / Block time / Nudge, eleven property rows, subtasks, timestamped notes, Archive and Delete |
| 18480 | `Confirmations / Web` | Four dialogs, below |
| 20020 | `People / Web` | Grouped by category — clients and partners, family and home, money and admin — each person a Notionist avatar, name, role and contact, a priority chip, how many things wait on you and how many you wait for, and Open. Tabs By category / By priority / A–Z |
| 21560 | `Person / Web` | Avatar at 72, contact line, category and priority chips, Email and Send a scheduling link. Then **waiting on you**, **you are waiting for her**, and a dated **history**, with Archive at the bottom |
| 23100 | `Person / New` | Pick a face from the Notionist set, name, category with "+ New category", a high-priority switch that explains what it changes, email, phone, where they are, how to reach them, notes, and the line "No invitation is sent. This is only your record of them." |
| 24640 | `Library / Web` | Resources table (resource, kind, kept in, added, Open) with one row deliberately "Not filed yet", then the Archive table: archived projects, folders, tasks and people, each with Restore and Delete for good |

Phone, at y=2800: `Today / Phone` (0), `Work / Phone` (500), `Area / Phone` (1000),
`Project / Phone` (1500), `People / Phone` (2000), `Calendar / Phone` (2500).

### The New task form, field by field

Task name · description · area / folder / project · status / priority / type ·
estimate / start / due · a time-blocking panel (switch, then date, from, to, which calendar, and
the line "It lands in Google Calendar as a task block, so the slot is gone before anyone else can
take it") · a stakeholder panel (person chip with their priority, "+ Add someone", a
"What are they waiting for?" field, and the note that nobody is invited into Dreda) ·
"This task cannot start until" · subtasks with their own estimates · notes ·
link a transaction / add a resource / repeat this task · footer with *Save and add another*,
Cancel, Create task.

### The confirmations

| Dialog | Wording | Buttons |
| --- | --- | --- |
| Delete a task | names the task and says it takes 3 subtasks and 2 notes with it | Cancel · Archive instead · **Delete task** |
| Archive a folder | says its 2 projects and 12 tasks go together and can be restored | Cancel · **Archive folder** |
| Delete an area | counts the 6 folders, 12 projects and 64 tasks, and asks you to type the area name | Cancel · Archive the area instead · **Delete everything** |
| Discard a draft | says the task already has a name, an estimate and a stakeholder | Keep editing · **Discard the draft** |

Archive is offered before delete every time. Nothing is deleted by archiving.

### Decisions worth knowing

- **A person is a record, not an account.** No invitations, no seats, no assignment. Each person has
  a name, a category, a priority flag, contact details and notes. Tasks carry a stakeholder and what
  they are waiting for, which is why work can be grouped by person or by category.
- **Notionist avatars.** `Avatar / Notionist` (component 46827) is a placeholder circle with a head
  and shoulders; its description says to swap in the real portrait. Six of them sit in the picker on
  `Person / New`.
- **The sidebar's top five projects are the fast path.** They are the only place in Time where a
  project is one click from anywhere.
- **Inner pages answer one question each.** An area page answers "what is in here"; a folder page
  the same, narrower; a project page "what is left and who is waiting".
- **Every list has a tail.** *Show all 21 tasks*, *All* next to top projects, *Hide done* on the Done
  group — nothing dead-ends.

### Still open

- Work's Table and Timeline tabs are labelled but not drawn; Tree is the drawn one.
- Time Insights has not had the verdict treatment the money Insights page got.
- The phone task sheet and the phone confirmations are not drawn.
- People still borrows the at-sign icon; it wants one of its own.
