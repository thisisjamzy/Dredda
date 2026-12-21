'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarClock, CalendarDays, Check, HandCoins, Pencil, Plus, ShoppingBasket, Wallet, type LucideIcon } from 'lucide-react';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import {
  Amount,
  amount,
  monthChoices,
  monthWord,
  onDay,
  oneTimeBasket,
  paymentFields,
  paymentMarks,
  PAYMENTS_DEFAULTS,
  PAYMENTS_LIST_ID,
  paymentSections,
  paymentsSummary,
  readyPlan,
  shortDay,
  sumOf,
  unpaid,
  useDone,
  usePayments,
  type MonthReturn,
  type PlannedPayment, unit } from '@/src/entities/Money';
import { OneTimeDialog } from '@/src/features/BudgetPlan';
import { ClosePaymentDialog, PostponeDialog } from '@/src/features/Payments';
import { AddFilter, FilterChips, type FieldLook } from '@/src/features/SortAndFilter';
import { BudgetCard, MonthPicker } from '@/src/widgets/BudgetMonth';
import { PageHead } from '@/src/widgets/PageHeader';
import { IconButton, MonthCalendar, PressButton } from '@/src/shared/ui';
import { PaymentRow, ReturnRow } from './PaymentRow';
import styles from './Payments.module.css';

const ICONS: Record<string, LucideIcon> = { wallet: Wallet, group: ShoppingBasket, amount: HandCoins, date: CalendarClock, name: Pencil };

/** Payments calendar (design page Payments calendar, section 1): what is due in a month, from baskets and debts. */
export function PaymentsScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const data = usePayments(params.get('month'));
  const { now, month, payments, returns, wallets, walletName, loading, budget } = data;
  const current = monthKeyOf(now);
  const word = monthWord(month);
  const fields = useMemo(() => paymentFields(payments, walletName), [payments, walletName]);
  const list = useListQuery({ listId: PAYMENTS_LIST_ID, fields, defaults: PAYMENTS_DEFAULTS });
  const shown = useQueried(payments, fields, list.query);
  const filtered = filterCount(list.query) > 0;
  const summary = paymentsSummary(shown, month, payments);
  const plan = useMemo(() => readyPlan(payments, wallets), [payments, wallets]);
  const shortOf = useMemo(() => new Map(plan.notCovered.filter((r) => r.walletId).map((r) => [r.payment.key, `${walletName(r.walletId)} is ${amount(r.short)} short`])), [plan, walletName]);
  // A chosen day belongs to its month, so changing month lets go of it.
  const [picked, setPicked] = useState<{ month: string; date: Date } | null>(null);
  const day = picked?.month === month ? picked.date : null;
  const [form, setForm] = useState<{ kind: 'close' | 'postpone'; payment: PlannedPayment } | { kind: 'new' } | null>(null);
  const { done, toast } = useDone();
  const close = () => setForm(null);
  const look: FieldLook = { icons: ICONS, now, money: amount };

  const go = (to: string) => {
    const q = new URLSearchParams(params.toString());
    if (to === current) q.delete('month');
    else q.set('month', to);
    const text = q.toString();
    router.replace(`/payments${text ? `?${text}` : ''}`, { scroll: false });
  };

  const choices = monthChoices(now, budget.txs).map((c) => ({ ...c, line: c.month === current ? 'This month' : c.month > current ? 'Next month' : 'Past month' }));
  const row = (p: PlannedPayment) => (
    <PaymentRow
      key={p.key}
      payment={p}
      now={now}
      walletName={p.walletId ? walletName(p.walletId) : ''}
      short={month === current ? (shortOf.get(p.key) ?? null) : null}
      canPay={month === current}
      onCloseMonth={() => setForm({ kind: 'close', payment: p })}
      onPostpone={() => setForm({ kind: 'postpone', payment: p })}
    />
  );
  const sections = paymentSections(shown, month, now);
  const dayRows = day ? onDay(shown, month, day.getDate()) : [];
  // Returns are money coming in: listed on their own, never in what is left to pay,
  // and hidden while the payments are filtered.
  const comingIn = filtered ? [] : returns;
  const dayReturns = day ? onDay(comingIn, month, day.getDate()) : [];
  const returnRow = (r: MonthReturn) => <ReturnRow key={r.key} item={r} now={now} walletName={r.walletId ? walletName(r.walletId) : ''} canRecord={month === current} />;
  const comingTotal = comingIn.filter((r) => !r.paid).reduce((t, r) => t + r.amount, 0);
  const nothing = unpaid(payments).length === 0;

  if (data.failed)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead main title="Payments calendar" back="/budget" backLabel="Back to Budget" />
        <p>Your payments could not be loaded. Check your connection, then open this page again.</p>
      </div>
    );

  return (
    <div className={`container ${styles.page}`}>
      <PageHead main
        title="Payments calendar"
        sub={loading ? undefined : summary.line}
        back="/budget"
        backLabel="Back to Budget"
        tools={
          <div className={styles.tools}>
            <AddFilter list={list} look={look} as="icon" />
            <IconButton icon={Check} label="Ready to pay" onClick={() => router.push('/payments/ready')} />
            <IconButton icon={Plus} label="Plan a payment" tone="accent" onClick={() => setForm({ kind: 'new' })} />
          </div>
        }
      />
      <div className={styles.columns}>
        <div className={styles.side}>
          {loading ? (
            <div className={styles.loading} aria-label="Loading payments" />
          ) : (
            <BudgetCard
              card={{
                tone: 'brand',
                label: month < current ? 'Not paid' : 'Still to pay',
                figure: summary.left,
                rows: [
                  { label: 'Paid', value: summary.paid },
                  { label: 'Overdue', value: summary.overdue },
                ],
                line: null,
                share: null,
              }}
              picker={<MonthPicker month={month} choices={choices} onChoose={go} />}
            />
          )}
          {!loading && !filtered && !nothing && month === current && (
            <dl className={styles.figures}>
              <div>
                <dt className={styles.muted}>Payments left</dt>
                <dd className={styles.figure}>{summary.count}</dd>
                <dd>
                  <a href="#payments-due" className={styles.small}>
                    {summary.split}
                  </a>
                </dd>
              </div>
              <div>
                <dt className={styles.muted}>Ready to pay</dt>
                <dd className={styles.figure}>
                  <Amount value={sumOf(plan.ready.map((r) => r.payment))} />
                </dd>
                <dd>
                  <Link href="/payments/ready" className={styles.small}>
                    Pay what you can cover
                  </Link>
                </dd>
              </div>
            </dl>
          )}
          <MonthCalendar
            year={Number(month.slice(0, 4))}
            month={Number(month.slice(5)) - 1}
            today={now}
            marks={paymentMarks([...shown, ...comingIn], month)}
            chosen={day}
            onDay={(date) => setPicked((p) => (p?.date.getTime() === date.getTime() ? null : { month, date }))}
            onMonth={(d) => go(addMonths(month, d))}
            legend="overdue"
          />
        </div>
        <div className={styles.main} id="payments-due">
          {filtered && (
            <div className={styles.chips}>
              <FilterChips list={list} look={look} />
              <AddFilter list={list} look={look} />
              <PressButton className={styles.link} onClick={list.clearFilters}>
                Clear
              </PressButton>
            </div>
          )}
          {loading ? null : day ? (
            <section aria-labelledby="chosen-day">
              <div className={styles.between}>
                <h2 id="chosen-day" className={styles.h2}>
                  {shortDay(day)}
                </h2>
                <PressButton className={styles.link} onClick={() => setPicked(null)}>
                  Show all
                </PressButton>
              </div>
              <ul>
                {dayRows.map(row)}
                {dayReturns.map(returnRow)}
              </ul>
              <p className={styles.muted}>{dayRows.length + dayReturns.length ? 'Nothing else is due that day.' : 'Nothing is due that day.'} Tap another day, or show all to see the month.</p>
            </section>
          ) : nothing ? (
            <section className={styles.empty} aria-labelledby="nothing-due">
              <span className={styles.emptyIcon} aria-hidden>
                <CalendarDays size={28} />
              </span>
              <h2 id="nothing-due" className={styles.h2}>
                {payments.length ? `Everything is paid in ${word}` : `Nothing to pay in ${word}`}
              </h2>
              <p className={styles.muted}>Payments from your baskets and debts show here when they are due. Plan one with the plus button.</p>
            </section>
          ) : sections.length ? (
            sections.map((s) => (
              <section key={s.key} aria-labelledby={`due-${s.key}`}>
                <div className={styles.strip}>
                  <h2 id={`due-${s.key}`}>{s.title}</h2>
                  <span className={styles.stripTotal}>{amount(s.total)} {unit()}</span>
                </div>
                <ul>{s.rows.map(row)}</ul>
              </section>
            ))
          ) : (
            <p className={styles.muted}>No payments left match these filters.</p>
          )}
          {!loading && !day && comingIn.length > 0 && (
            <section aria-labelledby="coming-in">
              <div className={styles.strip}>
                <h2 id="coming-in">Coming in from investments</h2>
                {comingTotal > 0.5 && <span className={styles.stripTotal}>+{amount(comingTotal)} {unit()}</span>}
              </div>
              <ul>{comingIn.map(returnRow)}</ul>
            </section>
          )}
        </div>
      </div>
      {form?.kind === 'close' && <ClosePaymentDialog onClose={close} payment={form.payment} onDone={done} />}
      {form?.kind === 'postpone' && <PostponeDialog onClose={close} payment={form.payment} now={now} onDone={done} />}
      {form?.kind === 'new' && (
        <OneTimeDialog
          onClose={close}
          month={month}
          now={now}
          basket={oneTimeBasket(budget.buckets)}
          categories={budget.categories.filter((c) => c.type === 'Expense')}
          wallets={wallets.filter((w) => w.type !== 'Savings Account')}
          onDone={done}
          payment
        />
      )}
      {toast}
    </div>
  );
}
