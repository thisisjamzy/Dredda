'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { exit, menuEnter, menuFrom, snap } from '@/src/shared/motion/tokens';
import { useScrollLock } from '@/src/shared/lib/useScrollLock';
import styles from './AnchoredMenu.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  /** Which edge of the trigger the menu lines up with. */
  align?: 'start' | 'end';
  /** Opens above its button, for one at the foot of the screen. */
  up?: boolean;
  label: string;
  /** menu for lists of choices; dialog for a small panel such as Install. */
  role?: 'menu' | 'dialog';
  /** Extra class, such as a wider panel. */
  className?: string;
  /** Holds the page still while open: for a menu as big as a page, such as the phone menu. */
  lock?: boolean;
  children: ReactNode;
};

/** A menu anchored under the button that opens it, on every screen size.
 *  Never a bottom sheet. Place it inside a positioned wrapper with its
 *  trigger. Escape and a click outside close it. */
export function AnchoredMenu({ open, onClose, align = 'start', up = false, label, role = 'menu', className, lock = false, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollLock(open && lock);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onDown = (e: PointerEvent) => {
      const wrapper = ref.current?.parentElement;
      if (wrapper && !wrapper.contains(e.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, onClose]);

  // Never past the edge of the screen: a menu lined up with a button near the
  // edge (the ... at the top right of a page) moves back in, with a small gap.
  useLayoutEffect(() => {
    const menu = ref.current;
    const wrapper = menu?.parentElement;
    if (!open || !menu || !wrapper) return;
    menu.style.marginLeft = '';
    menu.style.marginRight = '';
    const gap = 8;
    const box = wrapper.getBoundingClientRect();
    const width = menu.offsetWidth;
    const left = align === 'end' ? box.right - width : box.left;
    const right = left + width;
    const room = document.documentElement.clientWidth;
    const shift = right > room - gap ? room - gap - right : left < gap ? gap - left : 0;
    // A menu lined up with the end of its button is pinned by its right side,
    // where a left margin does nothing: it moves by its right margin instead
    // (the sort and filter panels on Transactions, James, 26 December 2026).
    if (shift !== 0) {
      if (align === 'end') menu.style.marginRight = `${-shift}px`;
      else menu.style.marginLeft = `${shift}px`;
    }

    // Up or down, whichever has room (James, 25 December 2026): a calendar
    // opened from a field near the foot of a phone screen opens upwards
    // instead of running off the bottom. With no room either way, it takes
    // the side with more and scrolls inside.
    menu.style.top = '';
    menu.style.bottom = '';
    menu.style.maxHeight = '';
    menu.style.overflowY = '';
    const height = menu.offsetHeight;
    // Inside a window or panel that clips (overflow), its edges are the limit,
    // not the screen's (James, 27 December 2026): a list at the foot of Plan
    // income was cut off, and scrolling it moved the window instead.
    let top = 0;
    let bottom = window.visualViewport?.height ?? window.innerHeight;
    for (let el = wrapper.parentElement; el && el !== document.body; el = el.parentElement) {
      const o = getComputedStyle(el);
      if (/(auto|scroll|hidden|clip)/.test(o.overflowY)) {
        const r = el.getBoundingClientRect();
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
      }
    }
    const below = bottom - box.bottom - gap * 2;
    const above = box.top - top - gap * 2;
    const goUp = up ? height <= above || above >= below : height > below && above > below;
    if (goUp !== up) {
      menu.style.top = goUp ? 'auto' : `calc(100% + ${gap}px)`;
      menu.style.bottom = goUp ? `calc(100% + ${gap}px)` : 'auto';
    }
    const space = goUp ? above : below;
    if (height > space) {
      menu.style.maxHeight = `${Math.max(160, space)}px`;
      menu.style.overflowY = 'auto';
    }
  }, [open, align, up]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          role={role}
          aria-label={label}
          className={`${styles.menu} ${align === 'end' ? styles.end : styles.start} ${up ? styles.up : ''} ${className ?? ''}`}
          initial={menuFrom}
          animate={menuEnter}
          exit={{ ...menuFrom, transition: exit }}
          transition={snap}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
