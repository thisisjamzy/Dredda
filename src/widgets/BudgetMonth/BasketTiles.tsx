'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { amount, type BasketTile } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './BasketTiles.module.css';
import page from './BudgetMonth.module.css';

const GROUPS: { flow: BasketTile['flow']; label: string }[] = [
  { flow: 'expense', label: 'Spending' },
  { flow: 'income', label: 'Income' },
  { flow: 'savings', label: 'Savings' },
  { flow: 'transfer', label: 'Moves' },
];

/**
 * Every basket in the month: what it has paid (or brought in, or saved) of
 * its plan. Redesigned (James, 28 December 2026): one card per basket with a
 * clear edge, grouped by spending, income and savings; the name first, the
 * figure large, then how far it is, then the details.
 */
export function BasketTiles({ tiles, month, when }: { tiles: BasketTile[]; month: string; when: 'past' | 'this' | 'ahead' }) {
  const ahead = when === 'ahead';
  const groups = GROUPS.map((g) => ({ ...g, tiles: tiles.filter((t) => t.flow === g.flow) })).filter((g) => g.tiles.length);
  return (
    <section className={page.section} aria-labelledby="budget-baskets">
      <div className={page.sectionHead}>
        <h2 id="budget-baskets" className={page.h2}>
          Baskets
        </h2>
        <Link href="/baskets" className={page.seeAll}>
          See all
        </Link>
      </div>
      {tiles.length === 0 ? (
        <p className={page.muted}>No basket has anything this month.</p>
      ) : (
        groups.map((g) => (
          <div key={g.flow} className={styles.group}>
            <h3 className={styles.groupHead}>
              {g.label}
              <span className={styles.groupCount}>{g.tiles.length}</span>
            </h3>
            <ul className={styles.tiles}>
              {g.tiles.map((t) => (
                <li key={t.id}>
                  <Link href={`/baskets/${encodeURIComponent(t.id)}?month=${month}`} className={`${styles.card} ${t.over > 0.5 ? styles.cardOver : ''}`}>
                    <span className={styles.head}>
                      <span className={styles.name}>{t.name}</span>
                      <ChevronRight size={18} aria-hidden className={styles.chevron} />
                    </span>
                    <span className={styles.figureRow}>
                      <span className={styles.figure}>{amount(t.figure)}</span>
                      <span className={styles.of}>{ahead ? 'planned' : when === 'this' ? `of ${amount(t.of)}` : ''}</span>
                    </span>
                    {!ahead && (
                      <span className={styles.track} aria-hidden>
                        <motion.span
                          className={`${styles.fill} ${t.over > 0.5 ? styles.fillOver : t.flow === 'expense' ? styles.fillPaid : styles.fillSaved}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: t.share }}
                          transition={spring}
                        />
                      </span>
                    )}
                    <span className={styles.meta}>
                      <span>{t.word}</span>
                      {t.over > 0.5 && <span className={styles.badge}>{amount(t.over)} over</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
