# Dreda design system: foundation

`Dreda.figcraft` is the design file. Tokens live in Figcraft variables and are generated from `build_tokens.py`.

## Files
- `build_tokens.py`: the source of truth for tokens. Run `python3 build_tokens.py dreda.variables.json`, then in Figcraft run `variable.import` on that file (it updates existing variables by name).
- `check_contrast.py`: checks text, status, money and chart colours against their backgrounds in Light and Dark. Run after any colour change.
- `tokens.css`: CSS custom properties exported from Figcraft. Light, Comfortable and Phone on `:root`; other modes on `[data-colour="Dark"]`, `[data-density="Compact"]`, `[data-layout="Tablet"]` and `[data-layout="Web"]`.
- `tokens.tailwind.css`: the same as a Tailwind v4 `@theme` block.
- `dreda.variables.export.json`: Figcraft's own export, for re-import elsewhere.

## Collections
| Collection | Modes | What it holds |
|---|---|---|
| Primitives | Value | 10 colour ramps (50 to 950), space, radius, border widths, font families and weights. Hidden from publishing: never use directly in designs. |
| Colour | Light, Dark | Semantic colours: bg, text, border, brand, accent, status, money types, priority, data viz. |
| Density | Comfortable, Compact | Control, row, card, chip and icon sizes. Comfortable for phone and tablet, Compact for web database tables. |
| Layout | Phone, Tablet, Web | Frame widths, breakpoints, grid, sidebar, header, bottom nav, side peek, responsive heading sizes. |

## Styles
- Text: Heading (Display, H1 to H3, sizes follow Layout), Title, Body, Label, Caption, Table, Amount (IBM Plex Mono).
- Effects: Elevation 1 Card, 2 Popover, 3 Modal, Nav; Focus Ring.
- Grids: Phone 4 col, Tablet 8 col, Web 12 col, Baseline 4.

## Rules
- Designs use Colour, Density and Layout variables only, never primitives or raw hex.
- Set a frame's Layout and Density mode to preview it on phone, tablet or web.
- Income, expenses, savings, transfers and debt always use their `money/*` colours.
- Accent lime is a fill, never text on white: use `accent/fg` for text.
- No long dashes in UI copy.
