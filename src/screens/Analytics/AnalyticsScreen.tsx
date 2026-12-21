'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChartNoAxesColumn, Check, Printer, ShoppingBasket, Tag, Wallet, type LucideIcon } from 'lucide-react';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useListQuery } from '@/src/core/shared/listQuery/useListQuery';
import { amount, ANALYTICS_DEFAULTS, ANALYTICS_LIST_ID, analyticsCards, analyticsFields, analyticsPeriod, analyticsScope, hasEnoughData, PERIOD_KINDS, useAnalytics, type PeriodKind } from '@/src/entities/Money';
import { usePerson } from '@/src/entities/Session';
import { ShareDialog } from '@/src/features/ShareEntries';
import { AddFilter, FilterChips, type FieldLook } from '@/src/features/SortAndFilter';
import { QuestionCard } from '@/src/widgets/AnalyticsCards';
import { PageHead } from '@/src/widgets/PageHeader';
import { ButtonLink, IconButton, PressButton } from '@/src/shared/ui';
import { PeriodPicker } from './PeriodPicker';
import styles from './Analytics.module.css';

const ICONS: Record<string, LucideIcon> = { wallet: Wallet, basket: ShoppingBasket, category: Tag, plan: Check };

/** Analytics (design page Analytics): nine questions about a period (ten with investments), compared with the one before. */
export function AnalyticsScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const { input, loading, failed } = useAnalytics();
  const { name } = usePerson();
  const [printing, setPrinting] = useState(false);
  const asked = params.get('period') as PeriodKind | null;
  const kind = asked && PERIOD_KINDS.includes(asked) ? asked : 'month';
  const period = useMemo(() => analyticsPeriod(kind, input.now), [kind, input.now]);
  const fields = useMemo(() => analyticsFields(input), [input]);
  const list = useListQuery({ listId: ANALYTICS_LIST_ID, fields, defaults: ANALYTICS_DEFAULTS });
  const scope = useMemo(() => analyticsScope(input, list.query, fields), [input, list.query, fields]);
  const cards = useMemo(() => (loading || failed ? [] : analyticsCards(input, scope, period)), [loading, failed, input, scope, period]);
  const look: FieldLook = { icons: ICONS, now: input.now, money: amount };
  const filtered = filterCount(list.query) > 0;
  const enough = hasEnoughData(input);

  const choose = (next: PeriodKind) => {
    const q = new URLSearchParams(params.toString());
    if (next === 'month') q.delete('period');
    else q.set('period', next);
    const text = q.toString();
    router.replace(`/analytics${text ? `?${text}` : ''}`, { scroll: false });
  };

  return (
    <div className={`container ${styles.page}`}>
      <PageHead main
        title="Analytics"
        sub={loading ? undefined : period.line}
        back="/home"
        backLabel="Back to Home"
        tools={
          <div className={styles.tools}>
            <AddFilter list={list} look={look} as="icon" />
            {enough && !loading && !failed && <IconButton icon={Printer} label="Print or share" onClick={() => setPrinting(true)} />}
          </div>
        }
      />
      {failed ? (
        <p>Your figures could not be loaded. Check your connection, then open this page again.</p>
      ) : (
        <>
          <div className={styles.controls}>
            <PeriodPicker kind={kind} now={input.now} onChoose={choose} />
            {filtered && <FilterChips list={list} look={look} />}
            <AddFilter list={list} look={look} />
            {filtered && (
              <PressButton className={styles.clear} onClick={list.clearFilters}>
                Clear
              </PressButton>
            )}
          </div>
          {loading ? (
            <div className={styles.grid} aria-label="Loading your figures">
              {[0, 1, 2].map((i) => (
                <div key={i} className={styles.skeleton} />
              ))}
            </div>
          ) : !enough ? (
            <section className={styles.empty} aria-labelledby="first-month">
              <span className={styles.emptyIcon} aria-hidden>
                <ChartNoAxesColumn size={28} />
              </span>
              <h2 id="first-month" className={styles.h2}>
                Your first month is still going
              </h2>
              <p className={styles.muted}>Analytics compares one period with the one before it. Keep adding what you spend and earn, and the answers show up here after your first full month.</p>
              <ButtonLink href="/new" block={false}>
                Add an entry
              </ButtonLink>
            </section>
          ) : (
            <>
              {scope.spendingOnly && <p className={styles.muted}>Only spending can be filtered this way, so the questions about income, savings, debt, checks and charges are left out.</p>}
              <div className={styles.grid}>
                {cards.map((c) => (
                  <QuestionCard key={c.id} card={c} />
                ))}
              </div>
            </>
          )}
        </>
      )}
      {printing && <ShareDialog open onClose={() => setPrinting(false)} owner={name} now={input.now} what={{ kind: 'answers', cards, line: period.line }} />}
    </div>
  );
}
