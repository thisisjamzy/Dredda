'use client';

// Payments over time on an investment's page (design: Investments, section
// 6): what was due against what was paid, by month or by week, every day on
// a real calendar, and the stretches paid before Dredda or missed.

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { Amount, amount, dayKeyOf, daysOf, EVERY_WORDS, periodWords, shortDayKey, STATE_WORDS, type Bucket, type DayState, type InvestmentSource, type PaymentPeriod, type Side } from '@/src/entities/Money';
import { recordStyles as styles } from '@/src/widgets/MoneyRecord';
import { monthGrid, WEEKDAYS, WEEKDAY_NAMES } from '@/src/shared/lib/monthGrid';
import { IconButton, PressButton, PressLink, Segmented } from '@/src/shared/ui';
import own from './PaymentsOverTime.module.css';

type Props = {
  source: InvestmentSource;
  now: Date;
  walletName: (id: string | null) => string;
  onSchedule: () => void;
  /** Returns: their schedule and first day are in Edit investment. */
  onEditReturns: () => void;
  onMarkGap: (side: Side) => void;
  onRemove: (period: PaymentPeriod) => void;
  /** A day tapped on the calendar: its records. */
  onDay: (key: string, side: Side) => void;
};

const SHOWN = { month: 6, week: 8 } as const;
const KEY: { state: DayState | 'paidOther'; label: string }[] = [
  { state: 'paid', label: 'Paid in Dredda' },
  { state: 'paidOther', label: 'Paid late or ahead' },
  { state: 'before', label: 'Paid before Dredda' },
  { state: 'missed', label: 'Missed' },
  { state: 'today', label: 'Due today' },
];
const count = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;

/** The section, for whichever sides have a schedule (money put in first). */
export function PaymentsOverTime({ source, now, walletName, onSchedule, onEditReturns, onMarkGap, onRemove, onDay }: Props) {
  const sides = (['put', 'return'] as Side[]).filter((x) => daysOf(source, x, now));
  const [side, setSide] = useState<Side>(sides[0] ?? 'put');
  const [by, setBy] = useState<'month' | 'week'>('month');
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [unpaidOpen, setUnpaidOpen] = useState(false);
  const p = daysOf(source, sides.includes(side) ? side : (sides[0] ?? 'put'), now);
  if (!p) return null;
  const s = p.schedule;
  const buckets = (by === 'month' ? p.months : p.weeks).slice(-SHOWN[by]);
  const top = Math.max(1, ...buckets.map((b) => b.due));
  const periods = (source.periods ?? []).filter((x) => x.side === s.side);
  const states = new Map(p.days.map((d) => [d.key, d]));
  // Past due days with no payment, missed or not, newest first.
  const unpaid = p.days.filter((d) => d.state === 'missed' || d.state === 'open').reverse();
  const firstMonth = { y: s.first.getFullYear(), m: s.first.getMonth() };
  const move = (delta: number) =>
    setMonth(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      if (d < new Date(firstMonth.y, firstMonth.m, 1) || d > now) return { y, m };
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  const amounts = [...s.amounts].sort((a, b) => a.from.localeCompare(b.from));
  const nowAmount = amounts.filter((a) => a.from <= dayKeyOf(now)).at(-1) ?? amounts[0];

  return (
    <section aria-labelledby="investment-over-time" className={own.section}>
      <div className={styles.between}>
        <h2 id="investment-over-time" className={styles.h2}>
          Payments over time
        </h2>
        <PressButton className={styles.link} onClick={s.side === 'put' ? onSchedule : onEditReturns}>
          Change
        </PressButton>
      </div>
      <p className={styles.muted}>
        {amount(nowAmount.amount)} {EVERY_WORDS[s.every]}
        {s.side === 'put' ? (s.walletId ? ` from ${walletName(s.walletId)}` : '') : s.walletId ? ` into ${walletName(s.walletId)}` : ''}, since {shortDayKey(dayKeyOf(s.first))} {s.first.getFullYear()}
        {amounts.length > 1 && `. Changed ${amounts.length - 1} ${amounts.length === 2 ? 'time' : 'times'}`}
      </p>
      {sides.length > 1 && (
        <Segmented
          label="Which payments"
          quiet
          value={s.side}
          options={[
            { value: 'put', label: 'Money put in' },
            { value: 'return', label: 'Returns' },
          ]}
          onChange={setSide}
        />
      )}

      <dl className={own.figures}>
        <div>
          <dt>Paid so far</dt>
          <dd>
            <Amount value={p.paid.amount} />
          </dd>
          {/* A thin bar of paid against due (issue 12). */}
          <dd className={own.bar} aria-hidden>
            <span style={{ width: `${Math.min(100, p.due.amount > 0 ? (p.paid.amount / p.due.amount) * 100 : 0)}%` }} />
          </dd>
          <dd className={styles.caption}>
            Of <Amount value={p.due.amount} /> due, {count(p.paid.count)}
          </dd>
        </div>
        {/* Every past due day with no payment, marked as missed or not (James, 25 December 2026). */}
        <div>
          <dt>Not paid</dt>
          <dd>
            <Amount value={p.missed.amount + p.open.amount} />
          </dd>
          <dd className={styles.caption}>
            {count(p.missed.count + p.open.count)}
            {p.missed.count + p.open.count > 0 && (p.missed.count === 0 ? ', none marked as missed' : p.open.count === 0 ? ', all marked as missed' : `, ${p.missed.count} marked as missed`)}
          </dd>
          {/* Tap to list the days (issue 14). */}
          {unpaid.length > 0 && (
            <dd className={styles.caption}>
              <PressButton className={styles.link} onClick={() => setUnpaidOpen((o) => !o)} aria-expanded={unpaidOpen}>
                {unpaidOpen ? 'Hide the days' : 'See the days'}
              </PressButton>
            </dd>
          )}
        </div>
        <div>
          <dt>Due today</dt>
          <dd>
            <Amount value={p.today ? p.today.amount : 0} />
          </dd>
          <dd className={styles.caption}>{p.today ? count(1) : 'Nothing today'}</dd>
        </div>
      </dl>

      {unpaidOpen && unpaid.length > 0 && (
        <ul className={own.unpaid} aria-label="Days not paid">
          {unpaid.map((d) => (
            <li key={d.key}>
              <PressButton className={own.unpaidRow} onClick={() => onDay(d.key, s.side)} aria-label={`${shortDayKey(d.key)}, ${STATE_WORDS[d.state]}. Record it or mark it as missed`}>
                <span>
                  {shortDayKey(d.key)} {d.date.getFullYear()}
                </span>
                <span className={styles.muted}>{d.state === 'missed' ? 'Missed' : 'Not paid'}</span>
                <span>
                  <Amount value={d.amount} />
                </span>
              </PressButton>
            </li>
          ))}
        </ul>
      )}

      <div className={own.chartHead}>
        <p className={styles.strong}>Paid against due</p>
        <Segmented
          label="Show by"
          quiet
          value={by}
          options={[
            { value: 'month', label: 'By month' },
            { value: 'week', label: 'By week' },
          ]}
          onChange={setBy}
        />
      </div>
      <div className={own.chart} role="img" aria-label={buckets.map((b) => `${b.label}: ${amount(b.before + b.inDredda)} paid of ${amount(b.due)}${b.missedCount ? `, ${b.missedCount} missed` : ''}`).join('. ')}>
        {buckets.map((b) => (
          <Bar key={b.key} b={b} top={top} />
        ))}
      </div>
      <ul className={own.key} aria-label="What the colours mean">
        <li>
          <span className={`${own.swatch} ${own.s_dredda}`} /> Paid in Dredda
        </li>
        <li>
          <span className={`${own.swatch} ${own.s_before}`} /> Paid before Dredda
        </li>
        <li>
          <span className={`${own.swatch} ${own.s_due}`} /> Due
        </li>
      </ul>

      <div className={own.calendarHead}>
        <p className={styles.strong} aria-live="polite">
          Every day, {new Date(month.y, month.m, 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' })}
        </p>
        <div className={own.arrows}>
          <IconButton icon={ChevronLeft} label="Previous month" size="md" onClick={() => move(-1)} />
          <IconButton icon={ChevronRight} label="Next month" size="md" onClick={() => move(1)} />
        </div>
      </div>
      <table className={own.grid}>
        <thead>
          <tr>
            {WEEKDAYS.map((d, i) => (
              <th key={i} scope="col" abbr={WEEKDAY_NAMES[i]}>
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month.y, month.m).map((week, w) => (
            <tr key={w}>
              {week.map(({ date, inMonth }) => {
                const d = inMonth ? states.get(dayKeyOf(date)) : undefined;
                const st = d?.state;
                const cls = !inMonth ? own.outside : st === 'late' || st === 'ahead' ? own.d_other : st ? own[`d_${st}`] : own.d_none;
                const words = d ? `${STATE_WORDS[d.state]}${d.paidOn ? `, on ${shortDayKey(dayKeyOf(d.paidOn))}` : ''}, ${amount(d.amount)}` : 'Nothing due';
                return (
                  <td key={date.toISOString()}>
                    {/* Every day opens its records (James, 27 December 2026). */}
                    {inMonth && (
                      <PressButton className={`${own.day} ${own.dayButton} ${cls}`} title={words} aria-label={`${date.getDate()}: ${words}. See the records`} aria-haspopup="dialog" onClick={() => onDay(dayKeyOf(date), s.side)}>
                        {date.getDate()}
                      </PressButton>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className={own.key} aria-label="What the days mean">
        {KEY.map((k) => (
          <li key={k.state}>
            <span className={`${own.swatch} ${k.state === 'paidOther' ? own.d_other : own[`d_${k.state}`]}`} /> {k.label}
          </li>
        ))}
      </ul>

      <PressLink className={styles.link} href={`/transactions?investment=${encodeURIComponent(source.id)}&month=${month.y}-${String(month.m + 1).padStart(2, '0')}`}>
        See {new Date(month.y, month.m, 1).toLocaleString('en-GB', { month: 'long' })}&apos;s transactions
      </PressLink>

      <div className={styles.between}>
        <p className={styles.strong}>Gaps and earlier payments</p>
        <PressButton className={styles.link} onClick={() => onMarkGap(s.side)}>
          Mark a gap
        </PressButton>
      </div>
      {p.open.count > 0 && (
        <p className={styles.muted}>
          {p.open.count === 1 ? '1 past day is' : `${p.open.count} past days are`} not accounted for. Record the payments, or mark the days as missed or paid before Dredda.
        </p>
      )}
      {periods.length === 0 && p.open.count === 0 && <p className={styles.muted}>No gaps. Every payment so far was made.</p>}
      <ul className={own.periods}>
        {periods.map((x) => {
          const w = periodWords(p, x);
          return (
            <li key={x.id} className={own.period}>
              <span className={`${own.periodIcon} ${x.kind === 'missed' ? own.periodMissed : ''}`} aria-hidden>
                {x.kind === 'missed' ? <X size={18} /> : <Clock size={18} />}
              </span>
              <span className={styles.rowText}>
                <span className={styles.strong}>{w.title}</span>
                <span className={styles.muted}>
                  {w.dates}
                  {x.note && `, ${x.note}`}
                </span>
              </span>
              <IconButton icon={X} label={`Remove: ${w.title}, ${w.dates}`} size="md" tone="plain" onClick={() => onRemove(x)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Bar({ b, top }: { b: Bucket; top: number }) {
  const h = (n: number) => `${Math.max(0, (n / top) * 100)}%`;
  return (
    <div className={own.barCol}>
      <div className={own.barArea}>
        <span className={own.barDue} style={{ height: h(b.due) }} />
        <span className={own.barStack} style={{ height: h(b.before + b.inDredda) }}>
          <span className={own.barDredda} style={{ flexGrow: b.inDredda }} />
          <span className={own.barBefore} style={{ flexGrow: b.before }} />
        </span>
      </div>
      {b.missedCount > 0 && <span className={own.missedChip}>{b.missedCount} missed</span>}
      <span className={own.barLabel}>{b.label}</span>
    </div>
  );
}
