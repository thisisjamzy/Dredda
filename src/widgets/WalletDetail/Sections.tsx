'use client';

import { motion } from 'motion/react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import {
  Amount,
  amount,
  chartTop,
  fcfa,
  FLOW_PERIODS,
  shortDay,
  signed,
  windowLabel,
  type BalanceCheckView,
  type CashFlow,
  type Cover,
  type DuePayment,
  type FlowPeriod,
  type HowYouUse,
  type PaysFor,
  type PlannedSplit, unit } from '@/src/entities/Money';
import { spring, staggerStep } from '@/src/shared/motion/tokens';
import { ButtonLink, Select } from '@/src/shared/ui';
import styles from './WalletDetail.module.css';

const weekday = (d: Date) => d.toLocaleString('en-GB', { weekday: 'short' });
const dayMonth = (d: Date) => d.toLocaleString('en-GB', { day: 'numeric', month: 'short' });

/** "Upcoming payments": what this month's payments from the wallet need,
 *  what is there to spend, and what is missing; then the payments. */
export function UpcomingCover({ walletId, inIt, spendable, cover, payments, moveFrom }: { walletId: string; inIt: number; spendable: number; cover: Cover; payments: DuePayment[]; moveFrom: string | null }) {
  const filled = cover.needed > 0 ? Math.min(1, spendable / cover.needed) : 1;
  const moveHref = `/new?type=transfer${moveFrom ? `&from=${moveFrom}` : ''}&to=${walletId}${cover.missing > 0 ? `&amount=${Math.ceil(cover.missing)}` : ''}`;
  return (
    <section aria-labelledby="upcoming-title" className={styles.upcoming}>
      <div className={styles.cover}>
        <h2 id="upcoming-title" className={styles.h2}>
          Upcoming payments
        </h2>
        <p className={styles.sub}>
          {cover.count === 0 ? 'Nothing left to pay from it this month' : `${cover.count} ${cover.count === 1 ? 'payment' : 'payments'} ${cover.until ? `until ${shortDay(cover.until)}` : 'left this month'}`}
        </p>
        <dl className={styles.trio}>
          <div>
            <dt>In it now</dt>
            <dd>
              <Amount value={inIt} />
            </dd>
          </div>
          <div>
            <dt>Spendable</dt>
            <dd>
              <Amount value={spendable} />
            </dd>
          </div>
          <div>
            <dt>Should be in it</dt>
            <dd>
              <Amount value={cover.needed} />
            </dd>
          </div>
        </dl>
        <span className={styles.track} aria-hidden>
          <motion.span className={styles.trackFill} initial={{ scaleX: 0 }} animate={{ scaleX: filled }} transition={spring} />
        </span>
        {cover.missing > 0 ? (
          <>
            <p className={styles.missing}>{fcfa(cover.missing)} is missing</p>
            <p className={styles.sub}>{cover.by ? `Move it in by ${shortDay(cover.by)} so every payment can go out.` : 'Move it in before these payments go out.'}</p>
            <ButtonLink href={moveHref} variant="accent" block={false} className={styles.smallButton}>
              Move money here
            </ButtonLink>
          </>
        ) : (
          cover.count > 0 && (
            <p className={styles.covered}>
              <CircleCheck size={18} aria-hidden /> It has enough for every payment.
            </p>
          )
        )}
      </div>
      {payments.length > 0 && (
        <ul className={styles.payList}>
          {payments.map((p) => (
            <li key={p.key}>
              {p.due ? (
                <span className={styles.dateBox}>
                  <span className={styles.dateDay}>{p.due.getDate()}</span>
                  <span className={styles.dateWeek}>{weekday(p.due)}</span>
                </span>
              ) : (
                <span className={styles.dateBox} aria-hidden />
              )}
              <span className={styles.payText}>
                <span className={styles.payName}>{p.name}</span>
                <span className={styles.payNote}>{p.basket}</span>
              </span>
              <Amount value={p.amount} className={styles.payAmount} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Cash flow": money in (grey) and out (pale red) for the period chosen. */
export function CashFlowChart({ flow, onPeriod }: { flow: CashFlow; onPeriod: (p: FlowPeriod) => void }) {
  const most = Math.max(0, ...flow.bars.flatMap((b) => [b.moneyIn, b.moneyOut]));
  const { top, step } = chartTop(most);
  const lines = [4, 3, 2, 1, 0].map((i) => i * step);
  return (
    <section aria-labelledby="flow-title" className={styles.flow}>
      <div className={styles.head}>
        <h2 id="flow-title" className={styles.h2}>
          Cash flow
        </h2>
        <Select label="Period" value={flow.period} options={FLOW_PERIODS} onChange={onPeriod} size="sm" />
      </div>
      <p className={styles.range}>{flow.range}</p>
      <dl className={styles.flowTotals}>
        <div>
          <dt>
            <span className={`${styles.dot} ${styles.dotIn}`} aria-hidden /> Money in
          </dt>
          <dd>
            <Amount value={flow.moneyIn} />
          </dd>
        </div>
        <div>
          <dt>
            <span className={`${styles.dot} ${styles.dotOut}`} aria-hidden /> Money out
          </dt>
          <dd>
            <Amount value={flow.moneyOut} />
          </dd>
        </div>
        <div>
          <dt>Left over</dt>
          <dd>
            <Amount value={flow.leftOver} signed />
          </dd>
        </div>
      </dl>
      <div className={styles.chart}>
        <ol className={styles.grid} aria-hidden>
          {lines.map((v) => (
            <li key={v}>
              <span>{amount(v)}</span>
            </li>
          ))}
        </ol>
        <ul className={styles.bars}>
          {flow.bars.map((b, i) => (
            <li key={b.full} className={styles.slot} aria-label={`${b.full}: ${fcfa(b.moneyIn)} in, ${fcfa(b.moneyOut)} out`}>
              <span className={styles.pair} aria-hidden>
                <motion.span className={`${styles.bar} ${styles.barIn}`} initial={{ scaleY: 0 }} animate={{ scaleY: top ? b.moneyIn / top : 0 }} transition={{ ...spring, delay: i * staggerStep }} />
                <motion.span className={`${styles.bar} ${styles.barOut}`} initial={{ scaleY: 0 }} animate={{ scaleY: top ? b.moneyOut / top : 0 }} transition={{ ...spring, delay: i * staggerStep }} />
              </span>
              <span className={styles.slotLabel} aria-hidden>
                {b.label}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** "How you use it": four figures from the last weeks and months. */
export function UseFigures({ use }: { use: HowYouUse }) {
  const months = use.months === 1 ? 'This month so far' : `Average of ${use.months} months`;
  return (
    <section aria-labelledby="use-title" className={styles.use}>
      <h2 id="use-title" className={styles.h2}>
        How you use it
      </h2>
      <dl className={styles.useFigures}>
        <div>
          <dt>How often you spend</dt>
          <dd>{use.often}</dd>
          <dd className={styles.figNote}>
            {use.entries} {use.entries === 1 ? 'entry' : 'entries'} in 4 weeks
          </dd>
        </div>
        <div>
          <dt>Average spend</dt>
          <dd>
            <Amount value={use.average} />
          </dd>
          <dd className={styles.figNote}>{unit()} each time</dd>
        </div>
        <div>
          <dt>Unplanned each month</dt>
          <dd>
            <Amount value={use.unplannedMonthly} />
          </dd>
          <dd className={styles.figNote}>{months}</dd>
        </div>
        <div>
          <dt>Needed each month</dt>
          <dd>
            <Amount value={use.neededMonthly} />
          </dd>
          <dd className={styles.figNote}>{months}</dd>
        </div>
      </dl>
    </section>
  );
}

/** "Planned or unplanned": spending in the last 4 weeks, split. */
export function PlannedOrNot({ split }: { split: PlannedSplit }) {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return (
    <section aria-labelledby="planned-title" className={styles.sideSection}>
      <h2 id="planned-title" className={styles.h3}>
        Planned or unplanned
      </h2>
      <p className={styles.sub}>{split.total > 0 ? `${fcfa(split.total)} spent in 4 weeks` : 'Nothing spent from it in 4 weeks'}</p>
      {split.total > 0 && (
        <>
          <span className={styles.splitBar} aria-hidden>
            {split.planned.share > 0 && <motion.span className={styles.splitPlanned} initial={{ flexGrow: 0 }} animate={{ flexGrow: split.planned.share }} transition={spring} />}
            {split.unplanned.share > 0 && <motion.span className={styles.splitUnplanned} initial={{ flexGrow: 0 }} animate={{ flexGrow: split.unplanned.share }} transition={spring} />}
          </span>
          <dl className={styles.splitList}>
            <div>
              <dt>
                <span className={`${styles.dot} ${styles.dotIn}`} aria-hidden /> Planned
              </dt>
              <dd>
                <Amount value={split.planned.amount} />
              </dd>
              <dd className={styles.figNote}>
                {split.planned.count} {split.planned.count === 1 ? 'entry' : 'entries'}, {pct(split.planned.share)}
              </dd>
            </div>
            <div>
              <dt>
                <span className={`${styles.dot} ${styles.dotOut}`} aria-hidden /> Unplanned
              </dt>
              <dd>
                <Amount value={split.unplanned.amount} />
              </dd>
              <dd className={styles.figNote}>
                {split.unplanned.count} {split.unplanned.count === 1 ? 'entry' : 'entries'}, {pct(split.unplanned.share)}
              </dd>
            </div>
          </dl>
        </>
      )}
    </section>
  );
}

/** "What it pays for": the baskets it paid in the last 4 weeks. */
export function WhatItPays({ rows }: { rows: PaysFor[] }) {
  return (
    <section aria-labelledby="pays-title" className={styles.sideSection}>
      <h2 id="pays-title" className={styles.h3}>
        What it pays for
      </h2>
      <p className={styles.sub}>Baskets, last 4 weeks</p>
      {rows.length === 0 ? (
        <p className={styles.sub}>Nothing yet.</p>
      ) : (
        <ul className={styles.pays}>
          {rows.map((r) => (
            <li key={r.label}>
              <span className={styles.paysRow}>
                <span>{r.label}</span>
                <Amount value={r.amount} />
              </span>
              <span className={styles.paysTrack} aria-hidden>
                <motion.span className={styles.paysFill} initial={{ scaleX: 0 }} animate={{ scaleX: r.share }} transition={spring} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Balance check": the latest count, as a statement for its window. */
export function BalanceCheck({ check }: { check: BalanceCheckView | null }) {
  return (
    <section aria-labelledby="check-title" className={styles.check}>
      <div className={styles.head}>
        <div>
          <h2 id="check-title" className={styles.h2}>
            Balance check
          </h2>
          {check && <p className={styles.sub}>{windowLabel(check.from, check.to)}</p>}
        </div>
      </div>
      {!check ? (
        <div className={styles.checkFoot}>
          <p className={styles.sub}>You have not counted this wallet yet. Count what is in it to see if it matches.</p>
          <ButtonLink href="/settings/reconcile" variant="secondary" block={false} className={styles.smallButton}>
            Check it
          </ButtonLink>
        </div>
      ) : (
        <>
          <dl className={styles.statement}>
            <div>
              <dt>Opening balance, {dayMonth(check.from)}</dt>
              <dd>{amount(check.opening)}</dd>
            </div>
            <div>
              <dt>Money in</dt>
              <dd>{signed(check.moneyIn)}</dd>
            </div>
            <div>
              <dt>Money out</dt>
              <dd>{check.moneyOut > 0 ? `-${amount(check.moneyOut)}` : '0'}</dd>
            </div>
            <div className={styles.strong}>
              <dt>Should be in it</dt>
              <dd>{amount(check.should)}</dd>
            </div>
            <div className={styles.strong}>
              <dt>You counted</dt>
              <dd>{amount(check.counted)}</dd>
            </div>
          </dl>
          <div className={styles.checkFoot}>
            <div className={styles.checkStatus}>
              {check.status === 'matched' ? <CircleCheck size={20} aria-hidden /> : <CircleAlert size={20} aria-hidden />}
              <div>
                <p className={styles.payName}>{check.status === 'matched' ? 'It matches' : check.status === 'explained' ? `Explained, ${amount(Math.abs(check.gap))}` : `Off by ${amount(Math.abs(check.gap))}`}</p>
                {check.status === 'off' && <p className={styles.payNote}>Record what is missing, or mark it unaccounted</p>}
              </div>
            </div>
            <ButtonLink href="/settings/reconcile" variant="secondary" block={false} className={styles.smallButton}>
              Check again
            </ButtonLink>
          </div>
        </>
      )}
    </section>
  );
}
