'use client';

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { Amount, amount, Words, type BudgetCard as Card } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './BudgetMonth.module.css';

const TONE = { brand: '', dark: styles.cardDark, graphite: styles.cardGraphite };

/** The month's card: money you expect (or that came in), with the month under its label. */
export function BudgetCard({ card, picker }: { card: Card; picker: ReactNode }) {
  return (
    <section className={`${styles.card} ${TONE[card.tone]}`} aria-labelledby="budget-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/login/pattern-white.svg" alt="" className={styles.pattern} />
      <div className={styles.cardTop}>
        <h2 id="budget-card" className={styles.cardLabel}>
          {card.label}
        </h2>
        {picker}
      </div>
      <p className={styles.cardFigure}>
        <Amount value={card.figure} currency />
      </p>
      {card.under && (
        <p className={styles.cardUnder}>
          <Words text={card.under} />
        </p>
      )}
      {card.rows.length > 0 ? (
        <dl className={styles.cardRows}>
          {card.rows.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd className={styles.pill}>{amount(row.value)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className={styles.cardBottom}>
          {card.share !== null && (
            <span className={styles.track} aria-hidden>
              <motion.span className={styles.fill} initial={{ scaleX: 0 }} animate={{ scaleX: card.share }} transition={spring} />
            </span>
          )}
          {card.line && <p className={styles.cardLine}><Words text={card.line} /></p>}
        </div>
      )}
    </section>
  );
}
