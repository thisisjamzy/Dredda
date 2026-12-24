'use client';

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import { amount, monthWord, type BasketRow } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { PressLink } from '@/src/shared/ui';
import { BasketIcon } from './BasketIcon';
import styles from './BasketsOverview.module.css';

type Props = {
  rows: BasketRow[];
  /** Filtered to one month: that month's amount and dates instead of the two months and bars. */
  month: string | null;
  monthLines: Map<string, string>;
  monthAmounts: Map<string, number>;
  /** "Your baskets" with search, filter and New basket. */
  tools: ReactNode;
  chips: ReactNode;
  empty: ReactNode;
  footer?: ReactNode;
};

const figure = (n: number, flow: BasketRow['flow']) => (n > 0.5 ? `${flow === 'income' ? '+' : ''}${amount(n)}` : 'Nothing');

/** Six small bars, one a month; the current month in colour. */
function Bars({ row }: { row: BasketRow }) {
  const top = Math.max(1, ...row.bars.map((b) => b.amount));
  return (
    <span className={styles.bars} aria-hidden>
      {row.bars.map((b) =>
        b.amount > 0.5 ? (
          <span key={b.month} className={styles.barTrack}>
            <motion.span
              className={`${styles.bar} ${b.current ? (row.flow === 'expense' || row.flow === 'transfer' ? styles.barNow : styles.barNowDark) : ''}`}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: Math.max(b.amount / top, 0.15) }}
              transition={spring}
            />
          </span>
        ) : (
          <span key={b.month} className={styles.barTrack}>
            <span className={styles.barNone} />
          </span>
        ),
      )}
    </span>
  );
}

/** Your baskets: the name and a tag (Fixed, Variable, One time, Savings), this
 *  month's amount, and on phones a marker only when next month changes; wider
 *  screens keep next month and the next six months as columns. */
export function BasketTable({ rows, month, monthLines, monthAmounts, tools, chips, empty, footer }: Props) {
  const nextBar = rows[0]?.bars.find((b, i, all) => all[i - 1]?.current);
  const nextMonthWord = nextBar ? monthWord(nextBar.month).slice(0, 3) : 'next month';
  const range = rows[0]?.bars.length ? `${monthWord(rows[0].bars[0].month)} to ${monthWord(rows[0].bars[rows[0].bars.length - 1].month)}` : '';
  return (
    <section className={styles.list} aria-labelledby="your-baskets">
      <div className={styles.listHead}>
        <h2 id="your-baskets" className={styles.h2}>
          Your baskets
        </h2>
        <div className={styles.tools}>{tools}</div>
      </div>
      {chips}
      {rows.length === 0 ? (
        empty
      ) : (
        <>
          {!month && (
            <div className={styles.phoneColumns} aria-hidden>
              <span>This month</span>
            </div>
          )}
          {!month && (
            <div className={styles.columns} aria-hidden>
              <span>Basket</span>
              <span className={styles.num}>This month</span>
              <span className={styles.num}>Next month</span>
              <span>{range}</span>
            </div>
          )}
          <ul className={styles.rows}>
            {rows.map((r) => (
              <li key={r.id}>
                <PressLink href={`/baskets/${encodeURIComponent(r.id)}`} className={`${styles.row} ${month ? styles.rowMonth : ''}`}>
                  <BasketIcon flow={r.flow} />
                  <span className={styles.nameCell}>
                    <span className={styles.name}>{r.name}</span>
                    {month ? (
                      <span className={styles.line}>{monthLines.get(r.id)}</span>
                    ) : (
                      <span className={styles.tagLine}>
                        <span className={`${styles.tag} ${r.tag === 'Variable' ? styles.tagVariable : ''}`}>{r.tag}</span>
                        {r.detail && <span className={styles.detail}>{r.detail}</span>}
                      </span>
                    )}
                  </span>
                  {month ? (
                    <span className={`${styles.num} ${styles.strong}`}>{figure(monthAmounts.get(r.id) ?? 0, r.flow)}</span>
                  ) : (
                    <>
                      <span className={`${styles.num} ${styles.strong} ${r.thisMonth > 0.5 ? '' : styles.mutedFigure}`}>{figure(r.thisMonth, 'expense')}</span>
                      {/* Phones: next month only when it changes, as a small marker. */}
                      {r.change && (
                        <span className={`${styles.num} ${styles.mark} ${r.change.up ? styles.markUp : ''}`}>
                          {r.change.up ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownRight size={14} aria-hidden />}
                          {amount(r.change.next)} in {nextMonthWord}
                          <span className="visually-hidden">, {r.change.up ? 'up' : 'down'} next month</span>
                        </span>
                      )}
                      <span className={`${styles.num} ${styles.next} ${r.nextMonth > 0.5 ? '' : styles.mutedFigure} ${r.change?.up ? styles.markUp : ''}`}>
                        {r.change && (r.change.up ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownRight size={14} aria-hidden />)}
                        {figure(r.nextMonth, 'expense')}
                      </span>
                      <Bars row={r} />
                    </>
                  )}
                  <ChevronRight size={18} aria-hidden className={styles.chevron} />
                </PressLink>
              </li>
            ))}
          </ul>
        </>
      )}
      {footer}
    </section>
  );
}
