# Dreda system map: what the app is for, and the screens we build

Source: `Kraig/Appflow.md` (13 Nov 2026). This map keeps every job the app does but removes the places where the same job is spread over several screens.

## 1. What Dreda is designed to do

Money mode runs one loop every month:

1. **Plan.** Baskets hold planned money (Expense, Income, Savings, Transfer; Fixed or Variable). Their items are the payments, allowances, set-asides and income lines. The month's budget is the baskets as they apply to that month.
2. **Pay.** As income arrives, planned payments become payable. The user pays them (one at a time, or in a batch through Ready to pay), records unplanned spending, and links spending to basket items.
3. **Correct.** Items go over plan (Cover or justify) or under plan (Reallocate). Wallets drift from reality (Reconcile, Unaccounted money).
4. **Review.** The month is reviewed and closed; Insights show patterns (unplanned spending, untracked money, plan against actual).

Time mode runs the same idea for hours: Areas, Sections, Projects and Tasks are planned, scheduled on the Calendar, prioritised on the Focus board, and reviewed in Insights.

## 2. Where the current flow is inefficient, and what we do instead

| Today | Problem | Redesign |
| --- | --- | --- |
| Budget, Budget basket (`/budget/basket`), Baskets, Basket detail (`/baskets/[id]`) | The same basket appears on two pages: once "in a month", once "all time", with different actions on each | **One Basket page** with a month switcher and an All time tab. Budget is the month view of all baskets |
| Basket detail "Record payment" sheet, Payments "Pay", Planning item "Add expense", Add transaction | Four ways to record the same payment, each with slightly different fields | **One recording path**: Add transaction, prefilled with the item. Every Pay button opens it |
| Payments, Ready to pay, Priorities | Three screens answer "what do I pay next?" | **One Payments page** with three views: Upcoming (by date), Ready to pay (covered by money received, confirm in one go) and Priorities (order and coverage). The drawer's Ready to pay card opens the Ready to pay view |
| Cover or justify (`/budget/cover`), Reallocate (`/budget/reallocate`) | Full pages for a short decision, taking the user away from the item | **Sheets on the item** (side panel on web) |
| Planning item page | Only reachable by drilling down; repeats the basket | **Item panel** inside the Basket page (side peek on web, full screen on phone) |
| Reconciliation, Reconciliation history, Reconcile balances (data check), Wallet audit | Four screens for "do my balances match?", two hidden in Settings | **Reconcile** page (from the Unaccounted for figure): Check balances, History. The data check moves to Settings > Tools as an advanced tool. Each wallet keeps an Audit tab |
| Month review, Check your items, What changed | Separate pages for one-off tasks | Month review becomes a **guided step on Budget** at month end. Item kinds and the migration report become callouts with a sheet |
| Basket analytics (retired), Resources (placeholder) | Dead ends | Not designed |
| Web "databases" with table, list, cards, board | Too many layouts | **Table only** on web and tablet, grouped rows on phone (agreed) |
| Sign up, Google and Apple sign in | Not used: invite only | Email and password sign in only (agreed) |

## 3. Screens to design

### Money
| Screen | Phone | Web | Notes |
| --- | --- | --- | --- |
| Dashboard (Home) | done | done | Spending donut, Income, cash flow |
| Transactions + details | done | done | Table only, unplanned handling |
| Add / Edit transaction | done (add) | to do | Web: side panel |
| **Budget (month)** | updated | done | Left to plan, plan against actual, baskets by type, month review step |
| **Basket** | done | done | Month and All time, items, Pay, Close for month |
| **Item panel** + Cover / Reallocate sheets | done | done | |
| New basket, Add item (forms) | done | done | Stacked form style; side panel on web |
| **Payments** (Upcoming, Ready to pay, Priorities) | done | done | One page, three views |
| Wallets, Wallet detail | detail done | to do | Audit tab |
| **Reconcile** | to do | to do | Check balances, History, explain the gap |
| Debts, Debt detail, debt forms | to do | to do | |
| Insights | to do | to do | Curated cards |
| Plan and forecast | to do | to do | Scenarios, board |

### Time
Today (phone done), Calendar, Focus, Projects and Areas, Project detail, Task form, Insights, Plan your time.

### Shared
Notifications, Settings (dialog on web), Onboarding (3 steps), Offline.

## 4. Build order

1. Budget, Basket, Item panel and sheets (the planning core).
2. Payments with Ready to pay and Priorities.
3. Wallets and Reconcile.
4. Debts, Insights, Plan and forecast.
5. Time mode screens.
6. Shared screens and onboarding.

## 5. Progress (13 November 2026)

Designed in Figcraft:
- `Budget / Web`: Planned for the month (left to plan, allocation bar by type), Available now card (waiting for income, still to pay, Unaccounted for with Reconcile), plan against actual tiles (Income, Expenses, Savings, Transfers), Needs your attention (over plan, ready to pay, leftover), Baskets table by type with status, unplanned spending footer.
- `Basket / Web / Cover or justify`: one basket for the month (Planned, Spent, Over; Close for November), Items table with month and All time tabs, Cover or justify panel (`Item panel / Cover or justify` component: cover from other budgets, reason, when dealt with, avoidable, note, Confirm).
- `Payments / Web / Ready to pay`: Paid, Still to pay, Overdue, Ready to pay tiles; one page with Upcoming, Ready to pay and Priorities views; ticked payments with editable wallet, waiting-for-income group, Confirm and record (undo 10 s).
- Phone: `Payments / Phone / Ready to pay`, `Basket / Phone`, `Basket / Phone / Cover or justify` (bottom sheet), `Budget / Phone` figures aligned.
- New components: `Basket row`, `Basket table header`, `Payment row`, `Item panel / Cover or justify`.

Added later on 13 November (details in `HANDOFF.md` section 8):
- `Payments / Web / Upcoming`, `Payments / Web / Priorities`, `Payments / Phone / Upcoming`, `Payments / Phone / Priorities`.
- `Basket / Web / Reallocate`, `Basket / Phone / Reallocate`.
- `Basket / Web / Item panel`, `Basket / Phone / Item`.
- `New basket / Phone`, `New item / Phone`, `Budget / Web / New basket`, `Basket / Web / New item`.
- `Payment row` gained the `Pay action`, `Selectable` and `Reorderable` properties.

Evening of 13 November (details in `HANDOFF.md` section 9 and `WORKFLOWS.md`): Ready to pay states after Confirm, the basket receipt with Print or share, and the basket menu.

Build order steps 1 and 2 are now fully designed. Next: Wallets (web list, Audit tab) and Reconcile, then Debts, Insights, Plan and forecast.

## Landing (14 November 2026)

Landing page and sign up: done, web and phone, on the `Landing` page. Sign up now exists on both platforms (invite code, email, password). Open: tablet, dark mode, the Android install steps, and field-level errors on the invite code.

## Insights and landing (14 November 2026)

Insights: rebuilt as a verdict, three actions and one chart; the old chart page kept as `Full breakdown`. Landing: rebuilt against the inspo references with a dark hero, inverted feature card, showcase sections and a lime steps panel. New component: `Mock / Phone`.

## Wallet detail (14 November 2026)

`Wallet detail / Web` built, with usage breakdowns in and out and the untracked alert. The Full breakdown page now has a header, a back link and a section nav, plus the unplanned and untracked sections.

## Time (14 November 2026)

Time redesigned around five places: Today, Work, Calendar, People, Library. Focus and Plan your time are removed as destinations and folded into Today and Calendar. Nine frames on the Time page. Open: Library, Work's Table and Calendar views, Time Insights, the phone task sheet, and the bucket against basket naming.

## 14 November 2026, evening — Time rebuilt

The first Time pass was rejected as far off the references and six frames were deleted. Rebuilt
against the new references:

- **Bucket is now Folder** in the design and the documents. Firestore stays `sections`.
- `Sidebar / Time` carries THE DAY, THE WORK and TOP PROJECTS with counts.
- Calendar: week, a new-event popover with four event types, and scheduling links.
- Work, and inner pages for Area, Folder and Project, each showing what is inside it.
- Project in three views: grouped list, board, gantt.
- The complete New task form, the task detail drawer, and four confirmation dialogs.
- People, Person and Add someone, with Notionist avatars and no invitations anywhere.
- Library: resources and the archive, with Restore.
- Six phone frames.

File saved at 6,298,301 bytes. Review copy refreshed as `Dreda-REVIEW-2026-11-14.figcraft`.

Still open: Work's Table and Timeline tabs, Time Insights in the verdict shape, the phone task
sheet, and an icon of its own for People.
