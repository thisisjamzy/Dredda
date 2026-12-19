# Reference: Dreda

Read-only copies from the older Dreda app (`Documents/Projects/Dreda`), taken on 19 December 2026. Dredda reuses Dreda's database and money logic so people moving across keep their finance data. Do not edit these copies; port what you need into Dredda's own code.

Dreda also manages time and tasks. Dredda does not. Skip anything about areas, projects, tasks, calendars, planners, scheduling or time.

| Folder | What it is |
|---|---|
| `build-kit/` | Dreda's `BUILD-KIT.md` and `BUILD-PROMPT.md` (how Dreda was built from its design), plus `SYSTEM-MAP.md`, `WORKFLOWS.md`, `CLICK-MAP.md`, `HANDOFF.md` |
| `docs/` | `BUDGET-FLOW-TYPES.md`, `UI-PLATFORM-RULES.md`, `ARCHITECTURE-RESPONSIVE.md`, and `prd/` (Firebase, auth, budgets, transactions, debts, PIN unlock, audit and reconciliation, notifications) |
| `source/firestore.rules`, `firestore.indexes.json`, `firebase.json` | The database layout and security rules. Dredda keeps the money collections exactly as they are |
| `source/functions-src/` | Cloud Functions: PIN set and check, stats aggregation |
| `source/packages-shared-recurrence/` | The shared recurrence package |
| `source/app/src/shared/` | The money logic to port: `firestore/` (typed refs, reads, writes), `budget/`, `debt/`, `fees/`, `listQuery/` (Notion-style filter and sort), `exchange/` (CSV and workbook import and export), `import/`, `notifications/`, `insights/`, `hooks/` |
| `source/app/src/logic/`, `viewmodels/` | One `useLogic` hook per Dreda screen: reference for how each screen reads and writes |
| `source/app/src/styles/` | Dreda's tokens and `globals.css`, including the motion tokens. Dredda replaces these with its own brand |
| `source/Appflow.md`, `dreda-README.md`, `app/README-STRUCTURE.md` | How the app is laid out |

Dreda's tests live in `Documents/Projects/Dreda/Kraig/test`. The money ones (budget, baskets, debts, wallets, transfers, imports, reconciliation) should be ported with the logic.
