'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { amount, type BasketTile } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './BudgetMonth.module.css';

/** Every basket in the month: what it has paid (or brought in, or saved) of its plan. */
export function BasketTiles({ tiles, month, when }: { tiles: BasketTile[]; month: string; when: 'past' | 'this' | 'ahead' }) {
  const ahead = when === 'ahead';
  return (
    <section className={styles.section} aria-labelledby="budget-baskets">
      <div className={styles.sectionHead}>
        <h2 id="budget-baskets" className={styles.h2}>
          Baskets
        </h2>
        <Link href="/baskets" className={styles.seeAll}>
          See all
        </Link>
      </div>
      {tiles.length === 0 ? (
        <p className={styles.muted}>No basket has anything this month.</p>
      ) : (
        <ul className={styles.tiles}>
          {tiles.map((t) => (
            <li key={t.id}>
              <Link href={`/baskets/${encodeURIComponent(t.id)}?month=${month}`} className={styles.tileCard}>
                <span className={styles.tileRow}>
                  <span className={styles.tileName}>
                    {t.name}
                    {t.over > 0.5 && <span className={styles.badge}>{amount(t.over)} over</span>}
                  </span>
                  <span className={styles.tileFigure}>{amount(t.figure)}</span>
                </span>
                <span className={styles.tileRow}>
                  <span className={styles.muted}>{t.word}</span>
                  {when === 'this' && <span className={styles.muted}>of {amount(t.of)}</span>}
                </span>
                {!ahead && (
                  <span className={styles.tileTrack} aria-hidden>
                    <motion.span
                      className={`${styles.tileFill} ${t.flow === 'expense' ? (t.over > 0.5 ? styles.tileOver : styles.barPaid) : styles.barSaved}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: t.share }}
                      transition={spring}
                    />
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
