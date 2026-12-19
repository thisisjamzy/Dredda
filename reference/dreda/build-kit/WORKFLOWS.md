# Dreda workflows: what happens step by step

Screens show where things are. This document says what the user does, in order, and what the app does back. Source for current behaviour: `Kraig/Appflow.md` (flows F1 to F14) and `Kraig/docs/BUDGET-FLOW-TYPES.md`. Screen names are frames in `Dreda.figcraft`. "Not designed" means no frame exists yet.

Status key: **Designed** (every step has a frame), **Partly** (main screen only), **Not designed**.

## Money

### W1. Ready to pay: confirm planned payments in one go. Designed
1. Entry: drawer Ready to pay card, the Ready to pay tile, a notification, or the Ready to pay tab on Payments. Frame: `Payments / Web / Ready to pay`, `Payments / Phone / Ready to pay`.
2. The app lists only payments that money received this month covers, in priority order, all ticked. Payments it cannot cover sit under "Not enough yet, waiting for income" and cannot be ticked.
3. Review each line: untick anything not being paid now; change the paying wallet in the row; a line whose amount differs from the plan is flagged in the warning colour (`... / Amount changed`).
4. The footer keeps a running "N selected, total".
5. Confirm and record. Each payment is written as its own transaction against its basket item. Nothing is recorded before this tap.
6. A toast shows "N payments recorded, total" with Undo for 10 seconds (`... / Recorded`). Undo deletes all of them again.
7. After that the tiles update (Paid up, Still to pay down, Ready to pay 0) and the list shows what is still waiting. See upcoming goes to the Upcoming view.
- Blocked cases: a frozen wallet cannot pay (the row asks for another wallet); an entry already recorded elsewhere drops out of the list.

### W2. Pay one planned payment. Designed
Payments, Upcoming view, Pay on a row (phone: tap the row) opens Add transaction with the item and wallet filled in and the amount due suggested. Save records it. Every other Pay button (basket item, item panel, notification "Mark paid") opens the same form: there is one recording path.

### W3. Decide what gets paid first. Designed
Payments, Priorities view. Drag to reorder (phone: hold and drag). The order is saved and is the order Ready to pay uses when income arrives. Each row shows Covered, partly covered ("9,400 of 18,500") or Not covered.

### W4. Print or share a basket as a receipt, or the whole budget as a PDF. Designed
1. Basket page, "..." menu (`Menu / Basket` component), Print or share.
2. Dialog on web, bottom sheet on phone (`Basket / Web / Print or share`, `Basket / Phone / Print or share`): live preview on one side, options on the other.
3. Options: Month; Paper (80 mm receipt, A5, A4); switches for Adjustments, Notes, QR code, Group items by status. The preview (`Receipt / 80 mm` component, with matching on/off properties) updates as they change.
4. Share opens the system share sheet with a PDF (image on phone if chosen). Export as PDF saves the file. Print opens the system print dialog.
- The receipt shows basket name, type and month, each item with amount, paid date and wallet, Planned, Spent and Over or Left, then adjustments, notes, QR code, date and who printed it.
5. The same dialog on the Budget page shares the whole month: `Budget / Web / Print or share`, A4 page, `Receipt / Budget A4`.
- Still to design: the A5 layout, and what someone without access sees when they scan the QR code.

### W5. An item goes over plan: cover or justify. Designed
Basket, item marked Over, Cover or justify panel. Take the difference from other budgets, give the reason, when it was dealt with and whether it was avoidable, Confirm. The item then reads "Over, justified". Undo lives on the adjustment in the basket.

### W6. An item has money left: reallocate. Designed
Basket, item panel, "left over" callout, Reallocate. Move amounts to budgets that need them, choose what happens to the rest, say whether the item is finished and why money was left, Confirm (enabled when the whole leftover is allocated).

### W7. Plan the month. Partly
Budget, New basket (form), New item (form, repeat), Budget shows Planned and Left to plan. Not designed: Edit basket and Edit item (same forms, prefilled), month review as a guided step, Close for month sheet ("How did it go?").

### W8. Record an expense, income, transfer or saving. Designed
Add transaction on phone is designed, including date and time pickers. Web side panel, edit, and the income, transfer and savings variants are designed. Not designed: templates, and "paid from Unaccounted money" as a wallet choice.

### W9. Balances do not match: reconcile. Designed on web, phone to do
Unaccounted for figure, Reconcile page, enter real balances per wallet, gap goes to Unaccounted, then explain it (expense from Unaccounted money, transfer from Unaccounted money, income that explains money found, or clear). History with Revert. Per wallet: Audit tab.

### W10. Debt. List designed, detail and forms to do
Add debt, plan repayments (they appear in Payments), record repayment, history.

## Shared

### W11. Menus. Partly
- Web drawer and phone bottom bar: designed (`HANDOFF.md` section 7).
- Top bar on every web page: search (Cmd K), month, bell, Add transaction: designed.
- Basket "..." menu: designed as `Menu / Basket` (Add item, Edit basket, Close for month, All transactions, Print or share, Archive, Delete).
- Not designed: item row menu, transaction row menu, wallet menu, profile menu, the Cmd K search results.

### W12. Settings. Designed on web, phone to do
Plan: a dialog on web and a page on phone, with the groups the app already has: Account (profile, preferences, notifications, connections), Money (wallets, budget and forecast), Time (work hours and tasks), Data (import and export, tools), About. Tools holds Categories, Transaction templates, Archived baskets, the balance data check, Audit reports and Backfill.

### W13. Import. Review step designed, the rest to do
What the app does today: projects and tasks from Excel or CSV, duplicates checked first, a report afterwards; a full Dreda backup restore; a template download (pick entities, one Excel file with a tab each); export.
Planned steps: 1 choose what to import and download the template, 2 upload the file, 3 map columns (only if headers do not match the template), 4 review: new, duplicate and invalid rows with a reason per row, 5 import, 6 report with counts and a link to what was created, plus Undo this import.

### W14. Insights. Designed on web, phone to do
What the app shows today on one page: period filter, KPI tiles, then cards for money in and out, balance change, where income went, planned against actual, unplanned spending, untracked money, debts, savings, projected balance, spending through the day and by year.
Plan: before designing, list each card against the data it reads (transactions, baskets and items, budget months, reconciliations, debts, wallets) and drop any card that has no reliable source. Then group what is left into three tabs: This month (plan against actual, unplanned, untracked), Trends (in and out, balance, by category, by year) and Position (savings, debts, forecast).

## Time

### W15. Time mode. Not designed, except `Today / Phone`
Flows in the app today: organise work (areas, sections, projects, tasks, import tasks); plan and do the day (Plan today picks at least 3 tasks, tick done, move unfinished to tomorrow, schedule with an availability check, Google Calendar sync, Focus board); track progress (project insights, Plan your time with auto-plan and send to calendar).
Design order: Today on web (the time dashboard), Calendar, Focus, Projects and Areas, Project detail, Task form, then Insights and Plan your time.

## Landing and sign up

### W16. Ask for an invite. Designed
`Landing / Web` or `Landing / Phone` -> Request an invite (top bar, hero, or the invite card) -> the form opens as a dialog on web and a sheet on phone -> email, name, what they want to sort out, consent switch -> Request an invite -> `Invite requested`: queue position and the promise of one email. The same email a second time gives `Already on the list` with the date it was asked and the position, and a way out to Sign in. From the confirmation, Save to home screen leads into W17.

### W17. Save to the home screen. Designed
Web: the install strip or the confirmation dialog -> `Save to home screen`, which splits into this computer (install from the address bar) and your phone (QR to dreda.app). Phone: `Add to home screen` with iPhone and Android chips and the three Safari steps -> I have done it -> `On the home screen` -> Open Dreda.

### W18. Sign up with a code. Designed
`I have an invite code` on either landing frame -> `Sign up / Web` or `Sign up / Phone` -> invite code, email, password -> Create account -> the app's Home. Already have an account? leads to Login. A wrong or spent code is not drawn yet; it should read on the field, as the other forms do.

### W19. Read Insights and act. Designed
`Insights` opens on the verdict, the three actions and one chart. Each action card leads straight into the screen that fixes it: reconcile for the leaking wallet, a new basket for the costs that repeat, a payment plan for the debts. "See the full breakdown" opens the previous chart-heavy page for anyone who wants to dig. The detail page is the second level, never the first.

## Time

### W20. Plan the day. Designed
Today opens on the timeline with a now line. Unscheduled work sits in the To plan rail. Drag one onto an hour, or press Place them for me and Dreda fills the free hours without writing over a Google event. Up next names the next block with Start now and Move it.

### W21. Organise the work. Designed
Work is the PARA tree: areas, buckets under them, projects under those. Every area offers New bucket and every bucket offers New project, so the middle layer is reachable. The same tree can be read as a Board, a Timeline, a Table or a Calendar. A project opens to its gantt, facts, people and resources.

### W22. Keep a promise. Designed
A person is attached to a task or project with a direction and a date. They show up in three places: the board's Waiting on someone column, the project's people card, and People, which splits into what they wait on from you and what you wait on from them. Late promises turn danger-coloured on Today as well.

### W23. Write a task down properly. Designed
The task panel carries status, priority, due date and estimate as chips; where it lives, when it is scheduled, what it waits for, who is waiting and whether money is linked as properties; then notes as prose with a slash menu, then subtasks. Put it on a day writes the calendar block.

### W24. Find anything in the work. Designed

Sidebar, Work. One card per area. Open the area, see its folders, its projects and what is next.
Open a folder, the same thing narrower. Open a project, the task list. Four clicks from nothing to
the task, and every stop on the way is a page you could have landed on directly.

### W25. Put a real task into the system. Designed

New task, from anywhere. Name it, say where it lives, how long it will take and when it is due.
Turn on the block and the hours leave your calendar. Say who is waiting and what for. Say what has
to happen first. Add the subtasks. Create. If you walk away mid-way, you are asked before the draft
goes.

### W26. Run a meeting without inviting anyone. Designed

Calendar, New event, type Meeting. Add the person from your own list; they get an email with the
details and no account. Or Scheduling links: set the hours you will take, send the link, and the
booking lands in the calendar you chose and attaches to the project you chose.

### W27. See who is waiting on you. Designed

The sidebar card says how many. People groups them by category and marks the high-priority ones.
Open a person and the page splits in two: what they are waiting on you for, and what you are
waiting on them for, with the dates. Nudge sends the email.

### W28. Put something down without losing it. Designed

Archive, never delete. Archive a folder and its projects and tasks go together and come back
together. Library lists everything archived with Restore next to it. Delete asks twice and, for an
area, asks you to type its name.
