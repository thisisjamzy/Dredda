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
| widgets | `src/widgets/` | Large sections: `AppShell` (the three navigations), `PageHeader` |
| features | `src/features/` | One user action each: record an expense, block a wallet, close a debt |
| entities | `src/entities/` | Dredda's business objects and their UI pieces (wallet card, transaction row) |
| core | `src/core/` | Dreda's money logic, ported. See below |
| shared | `src/shared/` | App-agnostic: motion tokens, `PressButton`, `PressLink`, `AnchoredMenu`, breakpoints |
| styles | `src/styles/` | Every visual value: tokens, base, layouts. One entry, `src/styles/index.css` |

## The money core (`src/core/`)

Dreda's Firestore types, refs, budget, debt, funding, recurrence, notifications, list query and finance maths, copied from `Documents/Projects/Dreda/Kraig/app/src` with the same folder tree under `src/core/`. Keeping the tree means a later port is mechanical: Dreda's `@/src/X` becomes `@/src/core/X`. Details of what was ported and what was cut are in `docs/PORTING.md`.

Rules for `src/core/`:

- It sits where entities sit. Features, widgets and screens may use it; it never imports them.
- Do not restyle or rename it. Fix bugs in place and add a test.
- Field names, types and IDs match Dreda's Firestore data exactly, so people moving across keep their data.

## Styling

- CSS Modules next to each component, plus the global tokens. No Tailwind.
- Every colour, space, radius, size and shadow is a `var(--...)` from `src/styles/tokens`. No raw hex, px spacing or inline styles in components.
- Brand: the main button is black, the accent and links are red `#E9041E`, the page is white. Red never means an error; problems are black with an icon and words.
- Type: `.text-h1` to `.text-h4` and `.text-amount` are Sora SemiBold; everything else is Inter.

## Screen sizes

| Name | Width | Navigation |
|---|---|---|
| Mobile | under 640 | Bottom bar flush to the bottom: Home, Wallets, plus, Baskets, Budget |
| Tablet | 640 to 1023 | Sticky top bar, hamburger opens the drawer |
| Web | 1024 and up | Sticky nav bar: Home, Track, Plan, Review (menus on hover), New entry, account menu |

All three navigations render; CSS shows the one that fits, so nothing jumps on first paint. Media queries use these numbers directly (CSS cannot read a variable there); `src/shared/config/breakpoints.ts` holds them for code. Page margins: 24, 40 and 64.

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
