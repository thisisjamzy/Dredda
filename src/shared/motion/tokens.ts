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
