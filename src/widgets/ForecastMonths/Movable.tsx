'use client';

import { useRef, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { useIsPhone } from '@/src/shared/lib/useIsPhone';
import { press, snap } from '@/src/shared/motion/tokens';
import styles from './ForecastMonths.module.css';

/** The month ("2027-03") or day ("2027-03-10") under a point on the screen, looking past the payment being held. */
function placeAt(x: number, y: number, held: HTMLElement | null): string | null {
  for (const el of document.elementsFromPoint(x, y)) {
    if (held?.contains(el)) continue;
    const place = el.closest<HTMLElement>('[data-place]')?.dataset.place;
    if (place) return place;
  }
  return null;
}

type Props = {
  label: string;
  className: string;
  onOpen: (el: HTMLElement) => void;
  /** The place it is held over, then null when it is let go. */
  onOver: (place: string | null) => void;
  onDrop: (place: string) => void;
  children: ReactNode;
};

/** A payment that can be dragged to another month or day, or pressed to choose one. Phones only press. */
export function Movable({ label, className, onOpen, onOver, onDrop, children }: Props) {
  const phone = useIsPhone();
  const button = useRef<HTMLButtonElement>(null);
  const dragged = useRef(false);
  const over = useRef<string | null>(null);
  const point = (e: MouseEvent | TouchEvent | PointerEvent) => ('clientX' in e ? placeAt(e.clientX, e.clientY, button.current) : null);
  return (
    <motion.button
      ref={button}
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      className={`${styles.movable} ${className}`}
      drag={!phone}
      dragSnapToOrigin
      dragMomentum={false}
      whileTap={press}
      whileDrag={{ scale: 1.03, zIndex: 5 }}
      transition={snap}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDrag={(e) => {
        const next = point(e);
        if (next !== over.current) onOver((over.current = next));
      }}
      onDragEnd={(e) => {
        const place = point(e) ?? over.current;
        over.current = null;
        onOver(null);
        if (place) onDrop(place);
        // The click that ends a drag is not a press.
        setTimeout(() => {
          dragged.current = false;
        }, 0);
      }}
      onClick={(e) => {
        if (!dragged.current) onOpen(e.currentTarget);
      }}
    >
      {children}
    </motion.button>
  );
}
