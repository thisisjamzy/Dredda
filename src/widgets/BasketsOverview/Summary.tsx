'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { spring } from '@/src/shared/motion/tokens';
import { Amount, amount, fcfa, type BasketsOverview } from '@/src/entities/Money';
import styles from './BasketsOverview.module.css';

/** The red card: regular spending a month, with regular income and savings
 *  (design: Baskets, "Regular spending, every month"). */
export function SummaryCard({ overview }: { overview: BasketsOverview }) {
  return (
    <section className={styles.card} aria-labelledby="regular-spending">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/login/pattern-white.svg" alt="" className={styles.pattern} />
      <span className={styles.pill}>
        {overview.count} {overview.count === 1 ? 'basket' : 'baskets'}
      </span>
      <div className={styles.cardMain}>
        <h2 id="regular-spending" className={styles.cardLabel}>
          Regular spending, every month
        </h2>
        <p className={styles.cardFigure}>
          <Amount value={overview.regular.spending} currency />
        </p>
      </div>
      <dl className={styles.cardRows}>
        <div>
          <dt>Regular income</dt>
          <dd className={styles.pill}>{amount(overview.regular.income)}</dd>
        </div>
        <div>
          <dt>Regular savings</dt>
          <dd className={styles.pill}>{amount(overview.regular.savings)}</dd>
        </div>
      </dl>
    </section>
  );
}

/** "245 000 FCFA in bigger costs ahead": one-time and yearly costs in the next six months. */
export function AheadNote({ ahead }: { ahead: BasketsOverview['ahead'] }) {
  if (!ahead) return null;
  return (
    <div className={styles.ahead}>
      <p className={styles.aheadTitle}>{fcfa(ahead.total)} in bigger costs ahead</p>
      <p className={styles.muted}>{ahead.text}</p>
    </div>
  );
}

const k = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)));

/** Spending planned in each of the next six months; a month opens its budget. */
export function SixMonths({ chart }: { chart: BasketsOverview['chart'] }) {
  const top = Math.max(1, ...chart.map((c) => c.total));
  return (
    <section className={styles.six} aria-labelledby="six-months">
      <h2 id="six-months" className={styles.h2}>
        The next 6 months
      </h2>
      <p className={styles.muted}>Choose a month to open its budget.</p>
      <ol className={styles.chart}>
        {chart.map((c) => (
          <li key={c.month}>
            <Link href={`/budget?month=${c.month}`} className={styles.chartLink} aria-label={`${c.label}: ${fcfa(c.total)} planned. Open its budget`}>
              <span className={styles.chartValue}>{k(c.total)}</span>
              <span className={styles.chartTrack}>
                <motion.span className={`${styles.chartBar} ${c.current ? styles.chartBarNow : ''}`} initial={{ scaleY: 0 }} animate={{ scaleY: Math.max(c.total / top, 0.02) }} transition={spring} />
              </span>
              <span className={`${styles.chartMonth} ${c.current ? styles.chartMonthNow : ''}`}>{c.label}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
