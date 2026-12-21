// Every duration, curve and spring in Dredda (docs/MOTION.md section 1).
// Import from here; never type a motion number inside a component.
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

/** Menus and pop-overs scale out of their trigger's corner. */
export const menuEnter = { opacity: 1, scale: 1, y: 0 };
export const menuFrom = { opacity: 0, scale: 0.96, y: -4 };

/** The landing page only (design: Scroll reveals and micro-interactions). */
const easeOut: Transition['ease'] = [0.22, 1, 0.36, 1];
export const reveal: Transition = { duration: 0.45, ease: easeOut };
export const revealFrom = { opacity: 0, y: 24 };
export const revealStep = 0.08;
export const headlineStep = 0.06;
export const windowFrom = { opacity: 0, y: 40 };
export const phoneFrom = { opacity: 0, y: 48 };
export const driftFrom = 48;
export const headerTurn: Transition = { duration: 0.2, ease: easeOut };
export const answerOpen: Transition = { duration: 0.25, ease: easeOut };
export const photoZoom = { scale: 1.04 };
export const arrowSlide = { x: 4 };
export const cardLift = { y: -4 };
export const countUp: Transition = { duration: 0.8, ease: easeOut };
export const bob = { y: [0, -6, 0] };
export const bobTransition: Transition = { duration: 6, ease: 'easeInOut', repeat: Infinity };
export const nudge = { y: [0, 4, 0] };
export const nudgeTransition: Transition = { duration: 0.45, ease: easeOut, delay: 0.8 };

/** The busy circle on a button: one full turn, steady, for as long as it waits. */
export const spin = { rotate: 360 };
export const spinTransition: Transition = { duration: 0.8, ease: 'linear', repeat: Infinity };
/** How long a button waits before showing the circle, so quick actions do not flash. */
export const BUSY_DELAY_MS = 150;

/** The caret in a code box: on, off, on. */
export const caretBlink = { opacity: [1, 1, 0, 0] };
export const caretTransition: Transition = { duration: 1, ease: 'linear', repeat: Infinity, times: [0, 0.5, 0.5, 1] };
