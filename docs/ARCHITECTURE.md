# How Dredda's code is organised

Next.js 16 (App Router), shipped as an installable web app (PWA). Decided by James on 19 December 2026, over Expo, so Dreda's code and the Motion library drop straight in.

## Layers

A module imports only from layers below it. ESLint enforces this (`eslint.config.mjs`).

| Layer | Folder | Holds |
|---|---|---|
| Routing | `app/` | Next.js routes only. Each `page.tsx` renders one screen and nothing else |
| app | `src/app/` | Global providers (Motion's reduced motion) and fonts. Next.js ignores `src/app` for routing because `app/` exists at the root |
| processes | `src/processes/` | Workflows across several features (not used yet) |
| screens | `src/screens/` | One folder per page: arranges widgets and features. No business logic |
| widgets | `src/widgets/` | Large sections: `AppShell` (the navigation down the side, the bottom bar, Search's keys), `PageHeader` |
| features | `src/features/` | One user action each: record an expense, block a wallet, close a debt |
| entities | `src/entities/` | Dredda's business objects and their UI pieces (wallet card, transaction row) |
| core | `src/core/` | Dreda's money logic, ported. See below |
| shared | `src/shared/` | App-agnostic: motion tokens, `PressButton`, `PressLink`, `AnchoredMenu`, breakpoints |
| styles | `src/styles/` | Every visual value: tokens, base, layouts. One entry, `src/styles/index.css` |

## The ledger (`src/core/ledger/`)

Dredda's new money model: wallets, entries, baskets, items and changes inside a ledger (`docs/build-kit/ledger/LEDGER-BUILD-KIT.md`). `index.ts` exports the sums, which are pure: no Firestore, no React. Build a `Book` with `bookOf(records)` once, and pass it to them. Saving and reading come in L2, in `src/core/ledger/store/`.

The rest of `src/core/`, described next, is what it replaces. It stays until every screen reads the ledger (L10). Do not add to it.

## The money core (`src/core/`)

Dreda's Firestore types, refs, budget, debt, funding, recurrence, notifications, list query and finance maths, copied from `Documents/Projects/Dreda/Kraig/app/src` with the same folder tree under `src/core/`. Keeping the tree means a later port is mechanical: Dreda's `@/src/X` becomes `@/src/core/X`. Details of what was ported and what was cut are in `docs/PORTING.md`.

Rules for `src/core/`:

- It sits where entities sit. Features, widgets and screens may use it; it never imports them.
- Do not restyle or rename it, except where `docs/build-kit/MONEY-BUILD-KIT.md` changes the money model. Fix bugs in place and add a test.
- Dredda has its own database; data comes across from Dreda by CSV upload. Field names may change, in the direction of `Audit/Dreda money logic brief.pdf`, each change with a migration.

## Styling

- CSS Modules next to each component, plus the global tokens. No Tailwind.
- Every colour, space, radius, size and shadow is a `var(--...)` from `src/styles/tokens`. No raw hex, px spacing or inline styles in components.
- Brand: the main button is black, the accent and links are red `#E9041E`, the page is white. Red never means an error; problems are black with an icon and words.
- Type: `.text-h1` to `.text-h4` and `.text-amount` are Sora SemiBold; everything else is Inter.

## Screen sizes

| Name | Width | Navigation |
|---|---|---|
| Mobile | under 640 | Bottom bar flush to the bottom: Home, Wallets, plus, Baskets, Budget |
| Tablet | 640 to 1023 | A rail of icons, 64 wide; its menu button slides the drawer over the page |
| Web | 1024 and up | From 1280 a drawer beside the page, 256 wide, that folds to a rail of icons, 72 wide (the choice is kept on the device). From 1024 to 1279 the rail, with the drawer sliding over, because the full drawer would squeeze the page |

The side navigation is `SideNav`, the phone one `BottomBar`; CSS shows the one that fits. A page has less room than the screen says, so tables tighten on laptops (from 1024 to 1439, Baskets to 1599). Media queries use these numbers directly (CSS cannot read a variable there); `src/shared/config/breakpoints.ts` holds them for code. Page margins: 24, 40 and 48.

Search (`src/features/Search`) opens from the navigation, the phone menu, or Ctrl K (Command K on a Mac); N starts a new entry. Neither key does anything while another dialog is open.

## Motion

`docs/MOTION.md`. Numbers live in `src/shared/motion/tokens.ts`. Every control is a `PressButton` or `PressLink`. Menus use `AnchoredMenu`, which opens under its button on every size, never as a bottom sheet.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server (Turbopack, no service worker) |
| `npm run build` | Production build with the service worker (uses webpack, see `next.config.ts`) |
| `npm test` | The ported money tests |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint, including the layer rule |
