# Dredda: start here (Claude Code)

Dredda is a personal finance app that is planned to become a fully digital, mobile-first bank. Stage 1 is a tracker where people enter their money by hand. The design is finished; this repo is where it gets built.

## Read first, in this order

1. `design/dredda-project-handover.md`: every product rule, design rule, screen and sample figure. It is the specification.
2. `docs/MOTION.md`: how every interaction moves. Use the Motion library (Framer Motion), never hand-written CSS keyframes or Tailwind animation classes.
3. `Audit/Dreda money logic brief.pdf` (21 December 2026): where the money logic is going, one ledger of real wallets with registers and plans that only read from it, built in six phases.
4. `reference/dreda/README.md`: the older Dreda app, whose money logic Dredda started from.

## Rules that always apply

- **Dredda's own data.** Dredda has its own database, separate from Dreda's. People bring their data across by upload (Settings, Import data: a statement CSV, or the zip from Dreda's Move to Dredda), never by sharing a database, so the layout under `users/{uid}/...` may change. Change it in the direction of the money logic brief, one phase at a time, with a migration that records what it changed. The ledger kit now says how. Keep Dreda's maths where the brief says keep (month figures, debt interest, coverage), fix it in place, and keep its tests passing until the brief retires that code.
- **Import and export match.** Every kind of record the export writes, the import reads back. When an entry's shape changes, change both and their tests together.
- **Finance only.** Leave out everything about time, tasks, projects, areas, calendars and scheduling.
- **Brand.** Black `#000000`, red `#E9041E`, white; Sora SemiBold for headings and amounts, Inter for the rest. Red never means an error. Full tokens are in the handover and the design file's variables.
- **Writing.** UK English, plain words, no em dashes anywhere (code comments, UI text, docs).
- **Layout.** One main heading per page; page title and its icon buttons on one row; menus anchored to their button, never bottom sheets; a pop-up in the middle of the page takes at least 70% of the window's width on tablet and desktop, up to 1600px (`src/shared/ui/Overlay.module.css`), with its fields two to a row and its buttons on the right at their own size (`PopupLayout.module.css`); a calendar is a real month grid. A list with sections is one list: its name on the left, small tabs on the far right of the same row (never full width), one drop-down there on a phone, no stacked or foldable sections. Nothing runs off the screen.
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
- **The ledger, Dredda's database.** `docs/build-kit/ledger/LEDGER-BUILD-KIT.md`. Groups L0 to L8 are built; `docs/build-kit/ledger/GO-LIVE.md` is the list for the day it goes live. L9 (new features, each designed first) and L10 (taking the old code out, at least a month after) are not started. Every save goes through `src/core/ledger/store`, gathered by `Draft` (`src/core/ledger/client`); pages read through `src/core/ledger/view/records.ts` until L10. It replaces `docs/build-kit/MONEY-BUILD-KIT.md`, which is kept for reference only.
- **This repository is public.** Real figures, people's names, backups and answers stay in `Audit/private/` (git ignores it), never in code, tests, commits or docs.
- `docs/BUILD-BRIEF.md` (the designs of 20 and 21 December 2026) is built.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
