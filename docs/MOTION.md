# Motion in Dredda

Every interactive element gets a small, quick response. Motion is written with the **Motion** library (formerly Framer Motion: `npm install motion`, imported from `motion/react`). No hand-written CSS keyframes, no CSS `transition` rules for interaction, no Tailwind `animate-*` or `transition-*` classes.

These rules come from the microinteraction pass on Dreda (19 December 2026), rebuilt here with the library instead of CSS.

## 1. One place for the numbers

Create `src/shared/motion/tokens.ts` and import from it everywhere. Never type a duration, curve or spring inside a component.

```ts
// src/shared/motion/tokens.ts
import type { Transition } from 'motion/react';

/** State changes: indicators, switches, check marks, layout. */
export const spring: Transition = { type: 'spring', stiffness: 400, damping: 25 };

/** Hover and focus: fast, never sluggish. */
export const snap: Transition = { duration: 0.16, ease: [0.22, 1, 0.36, 1] };
export const focus: Transition = { duration: 0.18, ease: [0.22, 1, 0.36, 1] };
export const exit: Transition = { duration: 0.14, ease: [0.22, 1, 0.36, 1] };

export const press = { scale: 0.97 };
export const lift = { y: -2 };
export const shake = { x: [-6, 6, -4, 4, 0] };
export const shakeTransition: Transition = { duration: 0.32, ease: [0.22, 1, 0.36, 1] };
export const staggerStep = 0.04;
```

## 2. Reduced motion, once

Wrap the app root in `<MotionConfig reducedMotion="user">`. With that in place, people who ask their device for less motion get no movement, only instant changes. Do not add per-component checks.

## 3. What moves, and how

| Element | Behaviour | How |
|---|---|---|
| Every button, link, tab, chip and icon button | Hover: slight lift or brightness. Tap: press to 0.97 | `whileHover` with `snap`, `whileTap={press}`. Build one `PressButton` (and `PressLink`) in `shared/ui` and use it everywhere |
| Save and other async buttons | Width stays fixed. The label cross-fades into a spinner, then a check bounces in, then back | Lock width from the measured idle width; `AnimatePresence mode="popLayout"` keyed by `idle`, `saving`, `saved`; the check uses `spring` with a scale from 0.4 |
| Tabs, segmented controls, the bottom bar, the nav bar | The highlight glides to the chosen item instead of snapping | One `motion.span` with a shared `layoutId` per group (for example `layoutId="nav-highlight"`), `transition={spring}` |
| Switches | The knob springs across | `layout` on the knob with `spring` |
| Focus rings | Grow out from the edge | `whileFocus` on an outline wrapper with `focus`, or a `motion.span` ring keyed to `:focus-visible` |
| Invalid fields | One horizontal shake | `animate={controls}`; call `controls.start(shake, shakeTransition)` when the error appears |
| Error messages | Fade and slide in, no jump below | `AnimatePresence` + `motion.div` animating `height: 0 → 'auto'`, `opacity`, `y: -4 → 0` |
| Modals, pop-overs, context menus, toasts, the side form panel | Enter and exit smoothly | Conditionally rendered inside `AnimatePresence`; menus scale from 0.96 out of their trigger's corner; exits use `exit` |
| Lists (transactions, wallets, baskets, debts, payments) | Rows come in one after another | Parent `variants` with `staggerChildren: staggerStep`; rows `opacity 0 → 1`, `y: 6 → 0`. Only on first load and on new rows, never on every re-render |
| Cards that open something (wallet cards, basket cards, analytics questions) | Lift 2px on hover, press on tap | `whileHover={lift}` with `snap`, `whileTap={press}`; on pointer devices only |
| Amounts that change | Count to the new figure | `useSpring` driving the displayed number; hidden amounts never animate |

## 4. Rules

- Hover effects only where there is a real pointer (`@media (hover: hover)` or Motion's `whileHover`, which ignores touch).
- Nothing moves for longer than about half a second. Most things finish in 150 to 200ms.
- Motion never changes layout size (use `transform`, `opacity` and `layout` animations, not width or margin).
- A tap must work even if an animation is still running.

## 5. If Dredda is built with Expo

Motion runs on web DOM elements (`motion.div`). An Expo app renders React Native components, which Motion cannot animate. Two ways through:

1. **Next.js (or Vite) as a PWA.** Same stack as Dreda, so Dreda's code and Motion drop straight in. Simplest if Dredda stays web-only, as planned.
2. **Expo for web.** Use **Moti** (built on Reanimated), which has the same ideas (`animate`, `exit`, `AnimatePresence`, springs) and also runs on web. Keep the tokens file above, swap the import.

James decides this before the app is scaffolded.
