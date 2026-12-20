'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, ChevronRight, CircleDot, HandCoins, Pencil, Percent, Plus, Printer, Scale, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { Amount, amount, DEBTS_DEFAULTS, DEBTS_LIST_ID, debtFields, debtsCount, debtsSummary, debtView, isDebt, listable, shortDay, takeDebtMessage, useDebts, useDone } from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { DebtDialog, ExpectedLoanDialog, LoanCameInDialog } from '@/src/features/Debts';
import { ShareDialog } from '@/src/features/ShareEntries';
import { AddFilter, FilterChips, SortControl, type FieldLook } from '@/src/features/SortAndFilter';
import { DebtCard, DebtTable } from '@/src/widgets/DebtsOverview';
import { recordStyles as styles } from '@/src/widgets/MoneyRecord';
import { PageHead } from '@/src/widgets/PageHeader';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, IconButton, PressButton } from '@/src/shared/ui';

const ICONS: Record<string, LucideIcon> = { side: Scale, who: UserRound, wallet: Wallet, next: CalendarClock, interest: Percent, state: CircleDot, left: HandCoins, name: Pencil };

/** Debts (design page Debts, section 1): what you owe and are owed, next payment first. */
export function DebtsScreen() {
  const data = useDebts();
  const { now, wallets, walletName, loading } = data;
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const views = useMemo(() => data.debts.filter(isDebt).map((d) => debtView(d, now)), [data.debts, now]);
  const expected = data.debts.filter((d) => d.status === 'planned' && d.expected && !d.archived);
  const fields = useMemo(() => debtFields(views, walletName), [views, walletName]);
  const list = useListQuery({ listId: DEBTS_LIST_ID, fields, defaults: DEBTS_DEFAULTS });
  const base = useMemo(() => listable(views, list.query), [views, list.query]);
  const shown = useQueried(base, fields, list.query);
  const filtered = filterCount(list.query) > 0;
  const summary = debtsSummary(filtered ? shown : views, now, filtered);
  const look: FieldLook = { icons: ICONS, now, money: amount };
  const [form, setForm] = useState<'new' | 'expected' | 'print' | null>(null);
  const [loan, setLoan] = useState<string | null>(null);
  const { done, toast } = useDone(takeDebtMessage);
  const came = expected.find((d) => d.id === loan);
  const closed = views.filter((v) => !v.open).length;
  const close = () => setForm(null);

  const dialogs = (
    <>
      {form === 'new' && <DebtDialog onClose={close} now={now} wallets={wallets} onDone={done} onExpected={() => setForm('expected')} />}
      {form === 'expected' && <ExpectedLoanDialog onClose={close} now={now} wallets={wallets} onDone={done} />}
      {came && <LoanCameInDialog onClose={() => setLoan(null)} now={now} loan={came} wallets={wallets} onDone={done} />}
      {form === 'print' && <ShareDialog open onClose={close} owner={preview ? 'Ama' : firstName(user?.displayName ?? '')} now={now} what={{ kind: 'debts', debts: shown }} />}
      {toast}
    </>
  );

  if (loading) return <div className={`container ${styles.page}`}><PageHead main title="Debts" back="/home" backLabel="Back to Home" /><div className={styles.loading} aria-label="Loading debts" /></div>;

  if (data.failed)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead main title="Debts" back="/home" backLabel="Back to Home" />
        <p>Your debts could not be loaded. Check your connection, then open this page again.</p>
      </div>
    );

  if (views.length === 0 && expected.length === 0)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead main title="Debts" back="/home" backLabel="Back to Home" />
        <section className={styles.empty} aria-labelledby="no-debts">
          <span className={styles.emptyIcon} aria-hidden>
            <HandCoins size={28} />
          </span>
          <h2 id="no-debts" className={styles.h2}>
            No debts yet
          </h2>
          <p className={styles.muted}>Add money you borrowed or lent. Dredda keeps track of what is left and when the next payment is due.</p>
          <Button block={false} onClick={() => setForm('new')}>
            Add a debt
          </Button>
        </section>
        {dialogs}
      </div>
    );

  return (
    <div className={`container ${styles.page}`}>
      <PageHead main
        title="Debts"
        sub={debtsCount(shown, views, list.query)}
        back="/home"
        backLabel="Back to Home"
        tools={
          <div className={styles.tools}>
            <AddFilter list={list} look={look} as="icon" />
            <IconButton icon={Printer} label="Print or share" onClick={() => setForm('print')} />
            <IconButton icon={Plus} label="New debt" tone="accent" onClick={() => setForm('new')} />
          </div>
        }
      />
      <div className={styles.columns}>
        <div className={styles.side}>
          <DebtCard label={summary.label} figure={summary.figure} line={summary.line} rows={summary.rows} />
          <dl className={styles.figures}>
            {summary.figures.map((f) => (
              <div key={f.label}>
                <dt className={styles.muted}>{f.label}</dt>
                <dd className={styles.figure}>
                  <Amount value={f.value} />
                </dd>
                <dd className={styles.caption}>
                  {f.href ? (
                    <Link href={f.href} className={styles.link}>
                      {f.sub}
                    </Link>
                  ) : (
                    f.sub
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className={styles.main}>
          <div className={styles.chips}>
            <SortControl list={list} />
            <FilterChips list={list} look={look} />
            <AddFilter list={list} look={look} />
            {filtered && (
              <PressButton className={styles.link} onClick={list.clearFilters}>
                Clear
              </PressButton>
            )}
          </div>
          {shown.length > 0 ? (
            <DebtTable debts={shown} />
          ) : (
            <p className={styles.muted}>
              {filtered ? 'No debts match these filters.' : 'Nothing owed, either way.'}{' '}
              {filtered && (
                <PressButton className={styles.link} onClick={list.clearFilters}>
                  Clear them
                </PressButton>
              )}
            </p>
          )}
          {closed > 0 && !filtered && (
            <PressButton className={styles.link} onClick={() => list.setQuery((q) => ({ ...q, filters: [{ id: 'closed', kind: 'rule', field: 'state', op: 'any_of', value: ['closed'] }] }))}>
              See {closed} closed {closed === 1 ? 'debt' : 'debts'}
            </PressButton>
          )}
          {expected.length > 0 && (
            <section aria-labelledby="expected-loans">
              <h2 id="expected-loans" className={styles.h2}>
                Loans you expect
              </h2>
              <ul>
                {expected.map((d) => (
                  <li key={d.id}>
                    <PressButton className={styles.expected} onClick={() => setLoan(d.id)}>
                      <span className={styles.rowText}>
                        <span className={styles.strong}>{d.name}</span>
                        <span className={styles.muted}>
                          {d.expected!.confirmed ? 'Confirmed' : 'Expected'} for {shortDay(d.expected!.date)}. Not counted yet
                        </span>
                      </span>
                      <span className={styles.strong}>{amount(d.expected!.amount)}</span>
                      <ChevronRight size={18} aria-hidden />
                    </PressButton>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      {dialogs}
    </div>
  );
}
