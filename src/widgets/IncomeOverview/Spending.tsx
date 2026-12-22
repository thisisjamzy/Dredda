'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { amount, planFigures, shortDay, type IncomePayment, type PlannedSpend } from '@/src/entities/Money';
import { PressButton, Select } from '@/src/shared/ui';
import { IncomeRing } from './IncomeRing';
import styles from './Spending.module.css';

const ALL = 'all';
const UNPLANNED = 'unplanned';
const items = (n: number) => (n === 1 ? '1 item' : `${n} items`);

type Props = {
  uses: PlannedSpend[];
  others: IncomePayment[];
  /** What came in, or is expected, less the plan. Below zero: more is planned than comes in. */
  notPlanned: number;
  spentOffPlan: number;
  /** Kept on the links, so an item opens in the same month. */
  query: string;
  /** Opens the plan; null in a month that is over. */
  onPlan: (() => void) | null;
  /** Under an item's row: a recorded payment that looks like it. */
  hint?: (use: PlannedSpend) => ReactNode;
  emptyPlan?: ReactNode;
};

/** What an income was planned for against what was paid, basket by basket, as
 *  Dreda's "Planned and spent". Each figure is said once; anything paid outside
 *  the plan is the last group. */
export function Spending({ uses, others, notPlanned, spentOffPlan, query, onPlan, hint, emptyPlan }: Props) {
  const [chosen, setChosen] = useState(ALL);
  const f = planFigures(uses);
  const choices = [{ value: ALL, label: 'All baskets' }, ...f.baskets.map((b) => ({ value: b.id, label: b.name })), ...(others.length ? [{ value: UNPLANNED, label: 'Unplanned' }] : [])];
  // A basket chosen in one month may have nothing in the next.
  const part = choices.some((c) => c.value === chosen) ? chosen : ALL;
  const toSpend = uses.filter((u) => u.planned - u.spent > 0.5).length;
  const unpaid = uses.filter((u) => u.spent <= 0.5).length;
  const planIt = onPlan && (
    <PressButton className={styles.link} onClick={onPlan}>
      Plan it
    </PressButton>
  );
  return (
    <section aria-labelledby="planned-and-spent" className={styles.spending}>
      <div className={styles.head}>
        <h2 id="planned-and-spent" className={styles.h2}>
          Planned and spent
        </h2>
        {choices.length > 2 && <Select size="sm" align="end" label="Basket" value={part} options={choices} onChange={setChosen} className={styles.choose} />}
      </div>
      {uses.length === 0 ? (
        <div className={styles.empty}>{emptyPlan}</div>
      ) : (
        <div className={styles.summary}>
          <div className={styles.share}>
            <IncomeRing percent={f.percent} said="of the plan is spent" />
            <p>
              <span className={styles.shareTitle}>of the plan is spent</span>
              <span className={styles.shareNote}>{unpaid ? `${items(unpaid)} not paid yet` : 'Every item has been paid'}</span>
            </p>
          </div>
          <dl className={styles.figures}>
            <div>
              <dt>Planned</dt>
              <dd>{amount(f.planned)}</dd>
              <dd>In {f.baskets.length === 1 ? '1 basket' : `${f.baskets.length} baskets`}</dd>
            </div>
            <div>
              <dt>Spent</dt>
              <dd>{amount(f.spent)}</dd>
              <dd>
                {f.over > 0.5 ? `${amount(f.over)} over` : 'Nothing went over'}
                {f.over > 0.5 && <span className={styles.wide}> on {items(f.overCount)}</span>}
              </dd>
            </div>
            <div>
              <dt>Left to spend</dt>
              <dd>{amount(f.left)}</dd>
              <dd>{toSpend ? `On ${items(toSpend)}` : 'All of it is spent'}</dd>
            </div>
            <div>
              <dt>Not planned</dt>
              <dd>{amount(Math.max(0, notPlanned))}</dd>
              <dd>{notPlanned > 0.5 ? (planIt ?? 'Had no plan') : notPlanned < -0.5 ? `${amount(-notPlanned)} too much planned` : 'All of it is planned'}</dd>
            </div>
          </dl>
        </div>
      )}
      {uses.length > 0 && (
        <div className={`${styles.row} ${styles.heads}`} aria-hidden>
          <span>Item</span>
          <span>{part !== UNPLANNED && 'Planned'}</span>
          <span>Spent</span>
          <span>{part !== UNPLANNED && 'How it went'}</span>
        </div>
      )}
      {f.baskets
        .filter((b) => part === ALL || part === b.id)
        .map((b) => (
          <div key={b.id} className={styles.group}>
            <div className={styles.basket}>
              <h3>{b.name}</h3>
              <span>
                {amount(b.spent)} of {amount(b.planned)}
              </span>
            </div>
            <ul>
              {uses
                .filter((u) => u.bucketId === b.id)
                .map((u) => (
                  <li key={u.key}>
                    <Link href={`/budget/${encodeURIComponent(u.bucketId)}/${encodeURIComponent(u.itemId)}${query}`} className={styles.row}>
                      <span className={styles.name}>
                        {u.name}
                        {u.day && <span className={styles.day}>{u.day}</span>}
                      </span>
                      <span className={styles.planned}>
                        <span className={styles.phone}>of </span>
                        {amount(u.planned)}
                      </span>
                      <span className={styles.spent}>{amount(u.spent)}</span>
                      <span className={u.differs ? styles.differs : styles.how}>{u.how}</span>
                    </Link>
                    {hint?.(u)}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      {others.length > 0 && (part === ALL || part === UNPLANNED) && (
        <div className={styles.group}>
          <div className={styles.basket}>
            <h3>Unplanned</h3>
            <span>{amount(spentOffPlan)} outside the plan</span>
          </div>
          <ul>
            {others.map((p) => (
              <li key={p.id}>
                <Link href={`/transactions/${encodeURIComponent(p.id)}`} className={styles.row}>
                  <span className={styles.name}>
                    {p.name}
                    <span className={styles.dayAlways}>{shortDay(p.date)}</span>
                  </span>
                  <span className={styles.spent}>{amount(p.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
