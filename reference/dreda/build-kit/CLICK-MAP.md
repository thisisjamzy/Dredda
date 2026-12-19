# Dreda click map: where every clickable element goes

Purpose: no dead ends. Every element a user can click or tap is listed with what it does and whether that destination is designed.

How it was made: `audit/click_inventory.py` reads `Dreda.figcraft` and lists the clickable elements on every screen frame (buttons, rows, tabs, chips, form rows, selects, icon buttons, cards). On the evening of 13 November 2026 it found 945 clickable elements on 66 frames. Re-run it after each design session: `python3 audit/click_inventory.py Dreda.figcraft`. The destinations and statuses below were assigned by hand from `WORKFLOWS.md` and `Kraig/Appflow.md`.

Status: **OK** destination is designed. **Action** changes something in place, no new screen needed. **Partly** destination exists on one platform or one state only. **Missing** nothing to land on yet.

## A. Navigation

| Element | Where | Goes to | Status |
|---|---|---|---|
| Home / Dashboard | Drawer, bottom bar | `Dashboard / Web`, `Dashboard / Phone` | OK |
| Transactions | Drawer, bottom bar | `Transactions / Web`, `/ Phone`, `/ Tablet` | OK |
| Budget | Drawer, bottom bar | `Budget / Web`, `Budget / Phone` | OK |
| Payments | Drawer | `Payments / ... / Upcoming` | OK |
| Priorities | Drawer (old grouping) | `Payments / ... / Priorities` | OK |
| Ready to pay card | Drawer footer | `Payments / ... / Ready to pay` | OK |
| Wallets | Drawer | `Wallets / Web` | OK |
| Baskets | Drawer | `Baskets / Web` | OK |
| Insights | Drawer, bottom bar | `Insights / Web` (4 views) | Partly (phone to do) |
| Debt | Drawer | `Debt / Web` | Partly (debt detail to do) |
| Plan and forecast | Drawer | Plan and forecast | Missing |
| Settings | Drawer footer | `Settings / Web` | OK |
| Profile row | Drawer footer | Profile menu (account, sign out) | Missing |
| Mode dropdown, Money to Time | Drawer footer, bottom bar button | `Mode menu`, then Time home | Partly (`Today / Phone` only) |
| Drawer collapse toggle | Drawer header | Collapsed drawer | OK (component state) |
| Search, Cmd K | Top bar | Search results | Missing |
| Month selector | Top bar | Month picker popover | Missing |
| Bell | Top bar | Notifications | Missing |
| Add transaction | Top bar (web) | `Transactions / Web / Add transaction` | OK |
| Back, Close | Headers, panels, sheets | Previous screen | OK |

## B. Buttons

| Button | Where | Goes to or does | Status |
|---|---|---|---|
| Sign in | Login | Dashboard | OK |
| Forgot password? | Login | `Forgot password` | OK |
| Send reset link | Forgot password | `... / Email sent` | OK |
| Back to sign in, Resend | Email sent | Login; resend with cooldown | OK |
| Request access | Login | Information sheet or mailto | Missing (sheet not drawn) |
| Save expense | Add transaction | Records, returns to the previous screen with a "saved" toast | Partly (toast state not drawn) |
| Done, Set time | Date and time pickers | Back to the form with the value | OK |
| Show 48 results | Filter sheet | Filtered list | OK |
| Edit, Edit transaction | Transaction details, peek | `Edit transaction / Phone` | Partly (web panel to do) |
| Duplicate | Transaction details, peek | Add transaction, prefilled | OK |
| Link to a basket item | Unplanned callout | Basket item picker | Missing |
| Keep as unplanned | Unplanned callout | Saves the reason, callout closes | Action (after state not drawn) |
| Review payments | Budget | Payments | OK |
| New basket | Budget | `New basket` form | OK |
| Create basket | New basket form | The new basket, empty | Missing (empty basket state) |
| Add item | Basket | `New item` form | OK |
| Add item (submit) | New item form | Back to the basket with the item listed | OK |
| Close for November | Basket | Close sheet: over or on plan, "How did it go?" | Missing |
| Cover or justify | Item, callout | `... / Cover or justify` | OK |
| Reallocate | Item panel callout | `... / Reallocate` | OK |
| Leave it for now | Item panel callout | Dismisses the callout | Action |
| Confirm | Cover or justify, Reallocate | Records the adjustment; item shows "Over, justified" or "Reallocated" | Partly (after state not drawn) |
| Add expense | Item panel | Add transaction, prefilled with the item | OK |
| Edit item | Item panel | New item form, prefilled | Partly (same form, edit title not drawn) |
| Plan a payment | Payments | `New item` form, kind Payment | OK |
| Pay | Upcoming row | Add transaction, prefilled | OK |
| Confirm and record | Ready to pay | `... / Recorded` with Undo | Partly (web only) |
| Undo | Toast | Deletes the recorded payments | Action |
| Review ready to pay, See upcoming | Payments footers | The named view | OK |
| Share, Export as PDF, Print | Print or share | System share sheet, file save, print dialog | Action (outside the app) |

## C. Rows and cards

| Element | Where | Goes to or does | Status |
|---|---|---|---|
| Card link button (round arrow) | Dashboard cards | Budget, Transactions, Payments: OK. Statistics, Wallets, Reconciliation | Partly |
| Unaccounted for, Review | Dashboard, Wallets | `Reconcile / Web` (3 views) | Partly (phone to do) |
| Wallet card | Dashboard, Wallets | Wallet detail | Partly (phone only) |
| Add wallet slot | Dashboard, Wallets | `New wallet / Phone` | Partly (web panel to do) |
| Transaction row | Phone lists | `Transaction details / Phone` | OK |
| Table row | Transactions table | `... / Peek open` | OK |
| Row checkbox | Transactions table | Bulk action bar | Missing |
| Group header, column header | Transactions table | Collapse group, sort | Action |
| Basket row | Budget | Basket page | OK |
| Item row | Basket | Item panel | OK |
| Budget line | `Budget / Phone` | `Basket / Phone`, `Basket / Phone / Item` | OK |
| Payment row tick | Ready to pay | Selects, footer total updates | Action |
| Payment row wallet | Ready to pay, Upcoming | Wallet dropdown | Missing (open state) |
| Payment row drag | Priorities | Reorders | Action |
| Budget rows in Cover and Reallocate | Panels | Amount field takes focus | Action |
| Upcoming bills card | Dashboard | Payments | OK |
| Task row, checkbox | `Today / Phone` | Task detail; mark done | Missing; Action |

## D. Form rows, fields and selects

| Element | Opens | Status |
|---|---|---|
| Date row | `Date picker` | OK |
| Time row | `Time picker` | OK |
| Amount | `Keypad` | OK |
| From wallet, Pay from, Usual wallet | `Picker sheet` (`Add transaction / Phone / Pick wallet`) | OK |
| Category | `Picker sheet`, same pattern | Partly (not drawn on a screen) |
| Budget item, Basket | `Picker sheet` (`Add transaction / Phone / Pick budget item`) | OK |
| Note, Name | Text entry | Missing (focused state) |
| Fees | Amount entry | Partly (keypad exists, state not drawn) |
| Kind of expense, Repeats, Need and priority | Option picker | Missing |
| Starts | Month picker | Missing |
| Currency chip | Currency picker | Missing |
| Template icon (form header) | Transaction templates | Missing |
| Any `Select` (filters, receipt options, reasons, wallets) | `Select menu` (`Payments / Web / Ready to pay / Wallet menu open`) | OK |
| Property row in the side peek | Edit that property in place | Missing |
| Email, Password, show or hide password | Typing; toggles visibility | OK |

## E. Tabs, chips, toggles

| Element | Does | Status |
|---|---|---|
| Type selector: Expense, Income, Transfer, Savings | Changes the form fields and the Save label | OK (all four drawn) |
| Kind selector: Payment, Allowance, Set aside | Changes the item form | Partly (only Payment drawn) |
| Payments tabs | Upcoming, Ready to pay, Priorities | OK |
| Basket tabs: month, All time | All time view of the basket | Partly (All time not drawn) |
| Budget tabs: Expenses, Income, Savings, Transfers | Baskets of that type | Partly (only Expenses drawn) |
| Data toolbar: view tabs, Filter, Sort, Group, Properties | Filter: OK (`... / Filter open`). Sort, Group, Properties: menus exist as components | Partly (not shown open on a screen) |
| Filter chips, quick date and time chips | Apply the filter or value | Action |
| Switches and toggle rows | On or off | Action |
| Segmented choices (Avoidable, Partly, and so on) | Select one | Action |
| Peek bar: open full page | Transaction full page on web | Missing |
| Peek bar: dock, more | Dock the panel; transaction menu | Action; Missing |
| "..." on basket | `Menu / Basket` | OK (component; not shown open on a screen) |

## F. What has to be designed so nothing is a dead end

In the order that closes the most dead ends first:

1. **Shared pickers and menus** (closes about 40 elements): option picker sheet used for wallet, category, basket item, kind, repeats, need and priority; `Select` dropdown open state; month picker; text entry focused state; row and transaction menus; bulk action bar.
2. **Transaction forms**: Add transaction on web (side panel), Edit, and the Income, Transfer and Savings variants; saved toast; item kind variants (Allowance, Set aside).
3. **After states**: Cover and Reallocate confirmed, Keep as unplanned, Ready to pay recorded on phone, new empty basket, Close for month sheet, basket All time tab, Budget type tabs.
4. **Top bar destinations**: Search, Notifications, Profile menu, Request access sheet.
5. **Missing pages**: Wallets list and wallet form, Reconcile, Baskets (all time), Debt, Insights, Plan and forecast, Settings, Import.
6. **Time mode**: everything behind the mode switch except Today on phone, including Task detail.

When a group is finished, change its rows above to OK and re-run the inventory script to catch new elements.

## G. Second pass, evening of 13 November 2026

Closed since the first pass: wallets, baskets, debt, insights, settings, import review, reconcile (three views), the shared `Picker sheet` and `Select menu`, add transaction on web, edit transaction, the income, transfer and savings variants of the form, the budget-level PDF and the basket receipt.

Still Missing, in the order I would close them:
1. Phone: the History and Explained so far views of Reconcile, and the changed-amount state of Ready to pay. The rest of the money screens now exist on phone.
2. Debt detail and the debt forms; wallet detail on web with its Audit tab; basket All time tab.
3. After states: Cover and Reallocate confirmed, Close for month sheet, new empty basket, saved toast.
4. Top bar: search results, notifications, profile menu, month picker.
5. Category, repeats, need-and-priority pickers shown on a screen (the component exists).
6. Plan and forecast, and all of Time mode except `Today / Phone`.

## H. Missing states (audit, 13 November 2026, late)

Screens exist; these are the states of them that do not. Checked against the file: no frame is named Empty, Loading, Offline, Error, Confirm, Delete, Saved or Closed, and only one menu is shown open. One frame uses the Dark colour mode (the colour sheet); no screen is drawn in Dark.

### P1, needed before the money side can be built
| State | Where | Why it matters |
|---|---|---|
| Cover or justify, confirmed | Basket, item | The flow has no visible end; the item should read "Over, justified" with the adjustment and an Undo |
| Reallocate, confirmed | Basket, item | Same: where the money went, and Undo |
| Close for month sheet, and the closed basket | Basket | A whole step in the monthly loop, referenced everywhere, never drawn |
| New basket created, empty | Budget, Baskets | What a basket looks like with no items, and how Add item is offered |
| Transaction saved | Add transaction | Confirmation and where the user lands |
| Delete confirmations | Transaction, item, basket, wallet | Destructive actions with no confirm step |
| Frozen wallet blocked | Add transaction, Ready to pay | The app blocks this today; the message is not designed |
| Nothing ready to pay, no income yet | Payments | Different from the Recorded state: nothing has been covered at all |
| Reconcile, History and Explained so far | Phone | Tabs are drawn, only Check balances is filled in |
| Ready to pay, amount changed | Phone | Exists on web only |

### P2, before shipping
| State | Where |
|---|---|
| Empty states | No transactions, no baskets, no wallets, no debts, nothing in Insights, no search results, first month |
| Loading and skeletons | Lists, charts, the dashboard on first paint |
| Offline and sync failed | The sync line in the drawer, and a banner |
| Save failed, validation errors | Every form; no field is shown in an error state |
| Field focused, typing | Every form: no text entry state exists |
| Menus shown open | Basket menu (the component exists but is not placed on a screen), item row menu, transaction row menu, profile menu, mode menu, month picker |
| Search results | The Cmd K panel and the phone search |
| Notifications | List and detail |
| Bulk selection | The transactions table has checkboxes but no selection bar |
| Import done | The report after importing, with undo |
| Revert and clear confirmations | Reconcile History, and clearing unaccounted money |

### P3, later
| State | Where |
|---|---|
| Dark mode | Every screen; the tokens exist, no screen uses them |
| Compact density | The web tables |
| Tablet | Only Login, Transactions and the two pickers exist |
| Collapsed sidebar | The component has the state; no screen shows it |
| Other data views | Board, Cards, Calendar; the components exist in the Data kit but no screen uses them |
| Onboarding, PIN unlock, request access sheet | Entry flows |
| Pickers on a screen | Category, repeats, need and priority: the `Picker sheet` component covers them, but none is shown in context |

## I. After the states pass (14 November 2026)

Section H's P1 list is done, and most of P2. What remains from that audit: loading skeletons, the profile and mode menus shown open, per-field focused states, and everything under P3 (dark mode, density, tablet, other data views, onboarding, PIN unlock, request access).

## J. Landing and sign up (14 November 2026)

| Element | Where it goes | Status |
| --- | --- | --- |
| Top bar: Request an invite | `Landing / Web / Request invite` | OK |
| Top bar: Sign in | `Login / Web` | OK |
| Top bar: How it works, Who it is for | Scrolls to the section on the same frame | Action |
| Hero: Request an invite | `Landing / Web / Request invite` | OK |
| Hero: I have an invite code | `Sign up / Web` | OK |
| Hero: Sign in link | `Login / Web` | OK |
| Install strip: Save to home screen | `Landing / Web / Save to home screen` | OK |
| Invite form: Request an invite | `Invite requested`, or `Already on the list` for a repeat email | OK |
| Invite form: Sign in (in the note) | `Login / Web` | OK |
| Invite requested: Save to home screen | `Save to home screen` | OK |
| Invite requested: Done | Back to `Landing / Web` | OK |
| Already on the list: Use another email | `Request invite` with the email cleared | OK |
| Save to home screen: Install / Not now | Browser install prompt, or back to the page | OK |
| Dialog close (x) | Back to `Landing / Web` | OK |
| Phone: Sign in link, Request an invite, I have an invite code | `Login / Phone`, `Request invite` sheet, `Sign up / Phone` | OK |
| Phone: Save to home screen | `Add to home screen` sheet | OK |
| Phone: iPhone / Android chips | Swaps the three steps; only iPhone is drawn | Partly |
| Phone: I have done it | `On the home screen` | OK |
| Phone: Open Dreda | The app's Home | OK |
| Sign up: Create account | The app's Home, first run | OK |
| Sign up: Already have an account? Sign in | Login | OK |
| Sign up: a wrong or spent invite code | Field-level error, not drawn | Missing |

## K. Insights, after the rebuild (14 November 2026)

| Element | Where it goes | Status |
| --- | --- | --- |
| Year / 2026 pickers | Changes the period the whole page describes | OK |
| Count that wallet | Reconcile for SGC Bali | OK |
| Make the baskets | New basket, pre-filled with the three repeating costs | Action |
| Set a plan | Debt detail with the payment plan form | Partly |
| See the full breakdown | `Insights / Web / Full breakdown` | OK |
| Chart bars | Hover reads the month and amount; tap on phone | Action |
| Verdict figures | Each should open what it is made of (income, spending, untracked) | Missing |

## L. Wallet detail and the breakdown (14 November 2026)

| Element | Where it goes | Status |
| --- | --- | --- |
| See the full breakdown (Insights) | `Insights / Web / Full breakdown`, which now has a back link and a section nav | OK |
| Breakdown: back to Insights | `Insights / Web` | OK |
| Breakdown: section nav | Scrolls to that section; only Cash flow is shown active | Partly |
| Wallet row (Wallets) | `Wallet detail / Web` or `/ Phone` | OK |
| Count this wallet | `Reconcile / Web / Check balances` for this wallet | OK |
| Add transaction | New transaction, wallet pre-filled | OK |
| Overflow menu on the wallet | Rename, freeze, archive; the menu is not drawn open | Missing |
| Untracked alert: Show those months | Transactions filtered to the months with the gap | Action |
| Overview / Transactions / Audit tabs | Only Overview is drawn | Partly |
| See the queue | `Payments / Web` | OK |
| A transaction row | The item panel for that transaction | OK |

## M. Time, first pass (14 November 2026) — SUPERSEDED BY N

| Element | Where it goes | Status |
| --- | --- | --- |
| Sidebar: Today, Calendar, People, Work, Library, Insights | The five places plus Insights | OK, Library not drawn |
| Sidebar: Waiting on you chip | `People / Web` | OK |
| Today: date select | Yesterday, today, tomorrow, or a date | Action |
| Today: Plan the week | `Calendar / Web` with the To plan rail open | OK |
| Today: a timeline block | The task panel, or the Google event | OK |
| Today: Start now, Move it | Starts the block, or opens the reschedule picker | Action |
| Today: 2 tasks are overdue | Today filtered to overdue | Action |
| Today: To plan chips | Dragged onto an hour, or Place them for me | Action |
| Calendar: Week, Month, Agenda | Same data, three views; only Week is drawn | Partly |
| Calendar: Place them for me | Fills free hours, never over a Google event | Action |
| Work: Tree, Board, Timeline, Table, Calendar | Views of the same tree; Tree and Board drawn, Timeline lives inside the project | Partly |
| Work: New bucket, New project | The create forms, with the parent already set | OK |
| Work: a project row | `Project / Web` | OK |
| Work: Archive row | Library, archive tab | Missing |
| Board: a card | The task panel | OK |
| Board: Waiting on someone column | Cards carry the person and how long | OK |
| Project: tabs | Overview drawn; Board, Timeline, Notes, Resources not | Partly |
| Project: Add someone | The person picker | Missing |
| Task panel: Put it on a day | The calendar picker, which writes the block | OK |
| Task panel: Waits for | The task it depends on | OK |
| People: Do it now, Promise a date, Nudge | The task, the date picker, the message | Partly |

---

## N. Time, after the rebuild (14 November 2026)

Section M is the first pass and no longer matches the file. This is the live map.

| Element | Where it goes | Status |
| --- | --- | --- |
| Sidebar: Today | `Today / Web` | OK |
| Sidebar: Calendar | `Calendar / Web / Week` | OK |
| Sidebar: People (with badge) | `People / Web` | OK |
| Sidebar: Work | `Work / Web` | OK |
| Sidebar: Library | `Library / Web` | OK |
| Sidebar: Insights | Time insights | Not drawn |
| Sidebar: a top project | `Project / Web / List` for that project | OK |
| Sidebar: All, next to TOP PROJECTS | `Work / Web`, Table tab, filtered to projects | Partly |
| Sidebar: waiting-on-you card | `People / Web`, filtered to waiting on you | OK |
| Work: Tree / Table / Timeline | Views of the same tree; Tree drawn | Partly |
| Work: New area, New project | The create forms, parent pre-set | Action |
| Work: filter tabs | Everything, Active, Due this week, Waiting, Archived | OK |
| Work: Open area | `Area / Web` | OK |
| Work: Open folder, on a folder row | `Folder / Web` | OK |
| Work: a project chip | `Project / Web / List` | OK |
| Area: back link | `Work / Web` | OK |
| Area: a folder card, Open folder | `Folder / Web` | OK |
| Area: a projects-table row, Open | `Project / Web / List` | OK |
| Area: New folder, New project, New task | The create forms | Action |
| Area: Show all 21 tasks | `Work / Web`, Table tab, filtered to the area | Partly |
| Folder: back link | `Area / Web` | OK |
| Folder: a resource | The resource, or its file | Action |
| Folder: Add resource | The add-resource form | Missing |
| Project: List / Board / Timeline | `Project / Web / List`, `/ Board`, `/ Timeline` | OK |
| Project: a task row or card | `Task / Detail panel` | OK |
| Project: New task, Add task here | `Task / New`, with group and project pre-set | OK |
| Project: Hide done | Collapses the Done group in place | Action |
| Project: Project settings | The project form | Missing |
| Timeline: a bar | `Task / Detail panel` | OK |
| Timeline: Block this week in the calendar | `Calendar / Web / Week` with the blocks placed | Action |
| Task panel: Mark done | Confirms nothing, ticks it, moves it to Done | Action |
| Task panel: Block time | `Calendar / Web / New event`, type Task block, pre-filled | OK |
| Task panel: Nudge | Emails the stakeholder | Action |
| Task panel: Cannot start until | The task it waits for | OK |
| Task panel: Linked spending | The transaction, or the picker | Action |
| Task panel: Archive task | Confirm, then it leaves the project and shows in Library | OK |
| Task panel: Delete task | `Confirmations / Web`, delete-a-task dialog | OK |
| Task form: Cancel, with fields filled | `Confirmations / Web`, discard-a-draft dialog | OK |
| Task form: Create task | Back to where you were, the task in place | Action |
| Task form: Save and add another | A fresh empty form, same parent | Action |
| Task form: + Add someone | The person picker, from `People` | Action |
| Task form: + Link a transaction | The transaction picker | Missing |
| Calendar: Day / Week / Month | Same data, three views; Week drawn | Partly |
| Calendar: New event | `Calendar / Web / New event` | OK |
| Calendar: Scheduling links | `Calendar / Web / Scheduling links` | OK |
| Calendar: an event card | The event, or the task behind a block | Action |
| Calendar: mini-month day | The week containing it | Action |
| Scheduling links: Copy | Copies the URL, toast | Action |
| Scheduling links: Create and copy | Saves it and copies the URL | Action |
| Scheduling links: Back to calendar | `Calendar / Web / Week` | OK |
| People: By category / By priority / A–Z | Three groupings of one list | Partly |
| People: a person row, Open | `Person / Web` | OK |
| People: Add someone, + Add to this category | `Person / New` | OK |
| People: Import contacts | The import flow | Missing |
| Person: back link | `People / Web` | OK |
| Person: Email Nadia | The mail client, or a draft | Action |
| Person: Send a scheduling link | `Calendar / Web / Scheduling links` | OK |
| Person: a task in either list | `Task / Detail panel` | OK |
| Person: Nudge Nadia | Emails her the task and what is needed | Action |
| Person: Archive Nadia | Confirm, then she leaves the list | Action |
| Person form: Add person | Back to `People / Web`, her row in place | Action |
| Person form: + New category | An inline field for the name | Action |
| Library: Resources / Archive / Templates | Resources and Archive drawn | Partly |
| Library: a resource, Open | The resource | Action |
| Library: Restore | Puts it back where it came from | Action |
| Library: Delete for good | A confirm dialog in the delete-an-area shape | Action |
