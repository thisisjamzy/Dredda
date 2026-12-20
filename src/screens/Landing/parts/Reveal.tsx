'use client';

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { cardLift, phoneFrom, reveal, revealFrom, revealStep, snap } from '@/src/shared/motion/tokens';

type Props = {
  children: ReactNode;
  className?: string;
  id?: string;
  as?: 'div' | 'article' | 'li';
  /** Place in a row of cards: each waits a little after the one before. */
  index?: number;
  /** phone: rises further, after its tile. */
  kind?: 'card' | 'phone';
  /** Lifts under a real pointer. */
  lifts?: boolean;
};

/** Fades up the first time a fifth of it is on screen, and never again on
 *  that visit. With reduced motion only the fade is left. */
export function Reveal({ children, className, id, as = 'div', index = 0, kind = 'card', lifts = false }: Props) {
  const Tag = motion[as];
  const delay = kind === 'phone' ? revealStep * 2 : index * revealStep;
  return (
    <Tag
      id={id}
      className={className}
      initial={kind === 'phone' ? phoneFrom : revealFrom}
      whileInView={{ opacity: 1, y: 0, transition: { ...reveal, delay } }}
      viewport={{ once: true, amount: 0.2 }}
      whileHover={lifts ? cardLift : undefined}
      transition={snap}
    >
      {children}
    </Tag>
  );
}
