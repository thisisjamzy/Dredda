'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, CircleArrowOutUpRight, CircleDot, HandCoins, Pencil, Plus, Printer, Repeat, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import { Amount, amount, investmentFields, INVESTMENTS_DEFAULTS, INVESTMENTS_LIST_ID, investmentsCount, investmentsSummary, investmentView, listableInvestments, takeDebtMessage, useDone, useInvestments, Words } from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { InvestmentDialog } from '@/src/features/Investments';
import { ShareDialog } from '@/src/features/ShareEntries';
import { AddFilter, FilterChips, SortControl, type FieldLook } from '@/src/features/SortAndFilter';
import { DebtCard } from '@/src/widgets/DebtsOverview';
import { InvestmentTable } from '@/src/widgets/InvestmentsOverview';
import { recordStyles as styles } from '@/src/widgets/MoneyRecord';
import { PageHead } from '@/src/widgets/PageHeader';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, IconButton, PressButton } from '@/src/shared/ui';
import own from './Investments.module.css';

const ICONS: Record<string, LucideIcon> = { next: CalendarClock, who: UserRound, wallet: Wallet, every: Repeat, state: CircleDot, left: HandCoins, name: Pencil };

/** Investments (design page Investments, section 1): what is still to recover, next return first. */
export function InvestmentsScreen() {
  const data = useInvestments();
  const { now, wallets, walletName, loading } = data;
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const views = useMemo(() => data.investments.map((i) => investmentView(i, now)), [data.investments, now]);
  const fields = useMemo(() => investmentFields(views, walletName), [views, walletName]);
  const list = useListQuery({ listId: INVESTMENTS_LIST_ID, fields, defaults: INVESTMENTS_DEFAULTS });
  const base = useMemo(() => listableInvestments(views, list.query), [views, list.query]);
  const shown = useQueried(base, fields, list.query);
  const filtered = filterCount(list.query) > 0;
  const summary = investmentsSummary(filtered ? shown : views, now);
  const look: FieldLook = { icons: ICONS, now, money: amount };
  const [form, setForm] = useState<'new' | 'print' | null>(null);
  const { done, toast } = useDone(takeDebtMessage);
  const closed = views.filter((v) => !v.open).length;
  const close = () => setForm(null);

  const dialogs = (
    <>
      {form === 'new' && <InvestmentDialog onClose={close} now={now} wallets={wallets} onDone={done} />}
      {form === 'print' && <ShareDialog open onClose={close} owner={preview ? 'Ama' : firstName(user?.displayName ?? '')} now={now} what={{ kind: 'investments', investments: shown }} />}
      {toast}
    </>
  );
  const head = <PageHead main title="Investments" back="/home" backLabel="Back to Home" />;

  if (loading)
    return (
      <div className={`container ${styles.page}`}>
        {head}
        <div className={styles.loading} aria-label="Loading investments" />
      </div>
    );

  if (data.failed)
    return (
      <div className={`container ${styles.page}`}>
        {head}
        <p>Your investments could not be loaded. Check your connection, then open this page again.</p>
      </div>
    );

  if (views.length === 0)
    return (
      <div className={`container ${styles.page}`}>
        {head}
        <section className={styles.empty} aria-labelledby="no-investments">
          <span className={styles.emptyIcon} aria-hidden>
            <CircleArrowOutUpRight size={28} />
          </span>
          <h2 id="no-investments" className={styles.h2}>
            No investments yet
          </h2>
          <p className={styles.muted}>Add money you put into a business or a bond. Dredda tracks each return and how much has come back.</p>
          <Button block={false} onClick={() => setForm('new')}>
            Add an investment
          </Button>
        </section>
        {dialogs}
      </div>
    );

  return (
    <div className={`container ${styles.page}`}>
      <PageHead
        main
        title="Investments"
        sub={investmentsCount(shown, views, list.query)}
        back="/home"
        backLabel="Back to Home"
        tools={
          <div className={styles.tools}>
            <AddFilter list={list} look={look} as="icon" />
            <IconButton icon={Printer} label="Print or share" onClick={() => setForm('print')} />
            <IconButton icon={Plus} label="New investment" tone="accent" onClick={() => setForm('new')} />
          </div>
        }
      />
      <div className={styles.columns}>
        <div className={`${styles.side} ${own.top}`}>
          <DebtCard label="Still to recover" figure={summary.figure} line={<Words text={summary.line} />} rows={summary.rows} />
          <dl className={`${styles.figures} ${own.stacked}`}>
            <div>
              <dt className={styles.muted}>Recovered</dt>
              <dd className={styles.figure}>{summary.percent}%</dd>
              <dd className={styles.caption}>Of all you put in</dd>
            </div>
            <div>
              <dt className={styles.muted}>{summary.profit.label}</dt>
              <dd className={styles.figure}>
                <Amount value={summary.profit.value} />
              </dd>
              <dd className={styles.caption}>
                {summary.profit.href ? (
                  <Link href={summary.profit.href} className={styles.link}>
                    {summary.profit.sub}
                  </Link>
                ) : (
                  summary.profit.sub
                )}
              </dd>
            </div>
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
            <InvestmentTable investments={shown} />
          ) : (
            <p className={styles.muted}>
              {filtered ? 'No investments match these filters.' : 'Nothing open now.'}{' '}
              {filtered && (
                <PressButton className={styles.link} onClick={list.clearFilters}>
                  Clear them
                </PressButton>
              )}
            </p>
          )}
          {closed > 0 && !filtered && (
            <PressButton className={styles.link} onClick={() => list.setQuery((q) => ({ ...q, filters: [{ id: 'closed', kind: 'rule', field: 'state', op: 'any_of', value: ['closed'] }] }))}>
              See {closed} closed {closed === 1 ? 'investment' : 'investments'}
            </PressButton>
          )}
        </div>
      </div>
      {dialogs}
    </div>
  );
}
