# Dredda: start here (Claude Code)

Dredda is a personal finance app that is planned to become a fully digital, mobile-first bank. Stage 1 is a tracker where people enter their money by hand. The design is finished; this repo is where it gets built.

## Read first, in this order

1. `design/dredda-project-handover.md`: every product rule, design rule, screen and sample figure. It is the specification.
2. `docs/MOTION.md`: how every interaction moves. Use the Motion library (Framer Motion), never hand-written CSS keyframes or Tailwind animation classes.
3. `reference/dreda/README.md`: the older Dreda app, whose database and money logic Dredda reuses so people moving across keep their data.

## Rules that always apply

- **Same data as Dreda.** Use Dreda's Firestore layout under `users/{uid}/...` unchanged (accounts, transactions, transfers, buckets, incomeLines, savingsGoals, debts and the rest). Field names, types and IDs stay as they are. Port Dreda's methods from `reference/dreda/source` rather than rewriting them, and keep their tests passing.
- **Finance only.** Leave out everything about time, tasks, projects, areas, calendars and scheduling.
- **Brand.** Black `#000000`, red `#E9041E`, white; Sora SemiBold for headings and amounts, Inter for the rest. Red never means an error. Full tokens are in the handover and the design file's variables.
- **Writing.** UK English, plain words, no em dashes anywhere (code comments, UI text, docs).
- **Layout.** One main heading per page; page title and its icon buttons on one row; menus anchored to their button, never bottom sheets; a calendar is a real month grid.
- **Money must come from somewhere.** No "add money": only expense, income, savings, transfer or debt entries. Calculated figures are never editable.

## Where things are

| Folder | What it holds |
|---|---|
| `design/` | `Dredda v1.3.figcraft` (the only design file), brand guidelines PDF, brand shapes, logos and PWA icons, photos (`IMages/`), references (`Design Inspo/`), the handover |
| `docs/` | Build notes: `ARCHITECTURE.md` (layers, styling, screen sizes, commands), `PORTING.md` (what came from Dreda), `MOTION.md` |
| `app/`, `src/`, `test/` | The app: routes, code in layers, and the ported money tests |
| `reference/dreda/` | Read-only copies from Dreda: its build kit and prompts, PRDs, Firestore rules and indexes, Cloud Functions, and the shared money logic |

The design file, the brand PDF and the photos are kept out of git (see `.gitignore`); they live in this folder on James's Mac only.

## Open decisions

- **Framework.** Decided 19 December 2026: Next.js 16 as a PWA, like Dreda. How the code is laid out: `docs/ARCHITECTURE.md`. What came from Dreda: `docs/PORTING.md`.
- The handover's section 8 lists the other open product questions.
- **Build next.** `docs/BUILD-BRIEF.md` lists every screen designed on 20 and 21 December 2026 (email code, avatar, entry kinds, New entry with preview, edit window, rows, wallet colours, filter groups, first start, check-ins, feature requests, currency, landing page) with frame IDs, data fields, rules, tests and the order to build them. Start there.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
