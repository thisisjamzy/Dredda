'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import { amount, type IncomePlanView } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './BudgetPages.module.css';

const share = (part: number, whole: number) => (whole > 0 ? Math.min(1, part / whole) : 0);

/** Each income: what it brings, what came in, and what it already pays for. */
export function IncomeRows({ view, href }: { view: IncomePlanView; href: (id: string) => string }) {
  return (
    <section aria-labelledby="income-rows">
      <h2 id="income-rows" className="visually-hidden">
        Each income
      </h2>
      <div className={styles.incomeHead} aria-hidden>
        <span>Income</span>
        <span>Expected</span>
        <span>Received</span>
        <span>Given a job</span>
        <span>Not planned yet</span>
      </div>
      <ul>
        {view.rows.map((r) => (
          <li key={r.id} className={styles.income}>
            <span className={styles.incomeName}>
              <Link href={href(r.id)} className={styles.incomeLink}>
                {r.name}
                <ChevronRight size={14} aria-hidden />
              </Link>
              <span className={styles.muted}>{r.detail}</span>
            </span>
            <span className={styles.incomeExpected}>{amount(r.expected)}</span>
            <dl className={styles.incomeFigures}>
              <div>
                <dt>Received</dt>
                <dd>{amount(r.received)}</dd>
              </div>
              <div>
                <dt>Given a job</dt>
                <dd>{amount(r.given)}</dd>
              </div>
              <div>
                <dt>{r.free < -0.5 ? 'Over by' : 'Not planned yet'}</dt>
                <dd className={styles.incomeFree}>{amount(Math.abs(r.free))}</dd>
              </div>
            </dl>
            <span className={styles.incomeBar} role="img" aria-label={`${Math.round(share(r.received, r.expected) * 100)}% received`}>
              <motion.span className={styles.fillGrey} initial={{ scaleX: 0 }} animate={{ scaleX: share(r.received, r.expected) }} transition={spring} />
            </span>
            <span className={styles.incomePays}>{r.paysFor ? `Pays for ${r.paysFor}` : 'Not linked to a basket yet'}</span>
          </li>
        ))}
      </ul>
      <p className={styles.incomeTotal}>
        <span>In all</span>
        <span className={styles.wideOnly}>{amount(view.expected)}</span>
        <span className={styles.wideOnly}>{amount(view.received)}</span>
        <span className={styles.wideOnly}>{amount(view.given)}</span>
        <span className={styles.incomeFree}>
          {amount(Math.abs(view.notPlanned))}
          <span className={styles.phoneOnly}> {view.notPlanned < -0.5 ? 'over' : 'not planned yet'}</span>
        </span>
      </p>
      {view.noIncome > 0.5 && (
        <p className={styles.small}>
          {amount(view.noIncome)} is planned in {view.noIncomeBaskets.join(', ')} without saying which income pays for it.
        </p>
      )}
    </section>
  );
}
