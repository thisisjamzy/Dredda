'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { exit, menuEnter, menuFrom, snap } from '@/src/shared/motion/tokens';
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
  children: ReactNode;
};

/** A menu anchored under the button that opens it, on every screen size.
 *  Never a bottom sheet. Place it inside a positioned wrapper with its
 *  trigger. Escape and a click outside close it. */
export function AnchoredMenu({ open, onClose, align = 'start', up = false, label, role = 'menu', className, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);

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
    const gap = 8;
    const box = wrapper.getBoundingClientRect();
    const width = menu.offsetWidth;
    const left = align === 'end' ? box.right - width : box.left;
    const right = left + width;
    const room = document.documentElement.clientWidth;
    const shift = right > room - gap ? room - gap - right : left < gap ? gap - left : 0;
    if (shift !== 0) menu.style.marginLeft = `${shift}px`;
  }, [open, align]);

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
