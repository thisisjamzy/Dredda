'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addMonths } from '@/src/core/shared/budget/monthBudget';
import { amount, ownersOf, debtMonth, debtsAhead, FLAG_WORD, monthWord, useBudget, useDebts, useDone, type DebtMonthLine } from '@/src/entities/Money';
import { RepaymentDialog } from './RepaymentDialog';
import { PressLink } from '@/src/shared/ui';
import { PageHead } from '@/src/widgets/PageHeader';
import styles from './DebtMonth.module.css';

const day = (d: Date | null) => (d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date');

/**
 * The Debt repayments basket (issue 26, James, 27 December 2026): the
 * debts budgeted in a month, each with its repayments, what was paid, and
 * what looks wrong, with the debt to open to change its plan.
 */
export function DebtMonth({ month: asked, from }: { month: string | null; from?: string | null }) {
  const data = useBudget(asked);
  const debts = useDebts();
  const { month, now } = data;
  const view = useMemo(() => debtMonth(data.budget.items, debts.debts, now, ownersOf(data.items)), [data.budget.items, debts.debts, now, data.items]);
  const ahead = useMemo(() => debtsAhead(debts.debts, now), [debts.debts, now]);
  const [open, setOpen] = useState<{ debt: { id: string; name: string }; line: DebtMonthLine & { scheduledId: string } } | null>(null);
  const { done, toast } = useDone();
  const href = (m: string) => `/baskets/debt-repayments?month=${m}${from ? `&from=${from}` : ''}`;
  if (data.loading || debts.loading) return <div className={`container ${styles.page}`} aria-label="Loading the debt repayments" />;
  return (
    <div className={`container ${styles.page}`}>
      <PageHead title="Debt repayments" sub="What each debt takes this month. Tap a repayment to change it." back={from === 'baskets' ? '/baskets' : `/budget?month=${month}`} backLabel={from === 'baskets' ? 'Back to Baskets' : 'Back to Budget'} />
      <div className={styles.months}>
        <PressLink href={href(addMonths(month, -1))} className={styles.step} aria-label="Month before">
          <ChevronLeft size={20} aria-hidden />
        </PressLink>
        <span className={styles.monthName}>{monthWord(month)}</span>
        <PressLink href={href(addMonths(month, 1))} className={styles.step} aria-label="Month after">
          <ChevronRight size={20} aria-hidden />
        </PressLink>
      </div>
      <section className={styles.total} aria-label="The month's total">
        <span className={styles.muted}>Planned in {monthWord(month)}</span>
        <span className={styles.figure}>{amount(view.planned)}</span>
        <span className={styles.muted}>
          {amount(view.paid)} paid, {amount(Math.max(0, view.planned - view.paid))} still to pay
        </span>
        {view.lent > 0.5 && <span className={styles.muted}>You also lent {amount(view.lent)}. The budget counts it with these.</span>}
        {view.doubtful > 0.5 && <span className={styles.warn}>{amount(view.doubtful)} of it looks wrong: see the debts marked below.</span>}
      </section>
      {view.groups.length === 0 ? (
        <p className={styles.muted}>No debt repayment is planned in {monthWord(month)}.</p>
      ) : (
        <ul className={styles.groups}>
          {view.groups.map((g) => (
            <li key={g.debtId ?? g.name} className={styles.group}>
              <div className={styles.row}>
                <span className={styles.name}>{g.name}</span>
                <span>{amount(g.planned)}</span>
              </div>
              {g.left !== null && <span className={styles.muted}>{amount(g.left)} left to pay on it today</span>}
              <ul className={styles.lines}>
                {g.lines.map((l) => {
                  const words = (
                    <>
                      <span className={styles.muted}>
                        {day(l.due)}
                        {data.walletName(l.walletId) ? `, from ${data.walletName(l.walletId)}` : ''}
                      </span>
                      <span className={styles.muted}>{l.paid >= l.planned - 0.5 && l.planned > 0 ? 'Paid' : l.paid > 0.5 ? `${amount(l.paid)} of ${amount(l.planned)}` : amount(l.planned)}</span>
                    </>
                  );
                  const { scheduledId } = l;
                  return (
                    <li key={l.itemId}>
                      {g.debtId && scheduledId && l.paid < 0.5 ? (
                        <button type="button" className={styles.lineButton} onClick={() => setOpen({ debt: { id: g.debtId!, name: g.name }, line: { ...l, scheduledId } })} aria-label={`Change ${g.name}, ${day(l.due)}`}>
                          {words}
                        </button>
                      ) : (
                        <div className={styles.row}>{words}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {g.flags.map((f) => (
                <p key={f} className={styles.flag}>
                  {FLAG_WORD[f]}
                </p>
              ))}
              {g.debtId ? (
                <PressLink href={`/debts/${encodeURIComponent(g.debtId)}`} className={styles.open}>
                  Open the debt to change its repayments
                </PressLink>
              ) : (
                <p className={g.paid >= g.planned - 0.5 ? styles.muted : styles.flag}>{g.paid >= g.planned - 0.5 ? 'Its debt was deleted. The payment is kept as a record.' : 'Its debt was deleted, but this line is still planned.'}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {/* The plan ahead (James, 28 December 2026): every debt, its next repayments and when it is cleared. */}
      <section className={styles.ahead} aria-labelledby="debt-plan">
        <h2 id="debt-plan" className={styles.h2}>
          The plan ahead
        </h2>
        {ahead.length === 0 ? (
          <p className={styles.muted}>You owe nothing.</p>
        ) : (
          <ul className={styles.groups}>
            {ahead.map((d) => (
              <li key={d.id} className={styles.group}>
                <div className={styles.row}>
                  <PressLink href={`/debts/${encodeURIComponent(d.id)}`} className={styles.name}>
                    {d.name}
                  </PressLink>
                  <span>{amount(d.left)} left</span>
                </div>
                {d.next.length === 0 ? (
                  <p className={styles.flag}>No repayment is planned. Open the debt to plan one.</p>
                ) : (
                  <ul className={styles.lines}>
                    {d.next.map((x) => (
                      <li key={x.date.toISOString()} className={styles.row}>
                        <span className={styles.muted}>{day(x.date)}</span>
                        <span className={styles.muted}>{amount(x.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <span className={styles.muted}>
                  {d.more > 0 ? `${d.more} more after these. ` : ''}
                  {d.clearsOn ? `Cleared on ${d.clearsOn.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.` : d.next.length ? 'The plan does not clear it yet.' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {open && <RepaymentDialog debt={open.debt} line={open.line} onClose={() => setOpen(null)} onDone={done} />}
      {toast}
    </div>
  );
}
