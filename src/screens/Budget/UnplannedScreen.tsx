'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, BarChart3, CalendarDays, Pencil, Tag, Wallet, type LucideIcon } from 'lucide-react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import { amount, emptyItem, monthChoices, UNPLANNED_LIST_ID, unplannedFields, unplannedView, useBudget, type ItemDraft, type PlanIdea } from '@/src/entities/Money';
import { BasketItemDialog } from '@/src/features/BasketItem';
import { AddFilter, FilterChips, type FieldLook } from '@/src/features/SortAndFilter';
import { usePreview } from '@/src/shared/lib/usePreview';
import { PressButton, PressLink, Toast } from '@/src/shared/ui';
import { BudgetCard, Figures, MonthBars, MonthPicker, PlanIdeaCard, UnplannedRows } from '@/src/widgets/BudgetMonth';
import styles from './Unplanned.module.css';

const ICONS: Record<string, LucideIcon> = { wallet: Wallet, category: Tag, amount: BarChart3, date: CalendarDays, name: Pencil };
const DEFAULTS = { filters: [], advanced: null, sorts: [], search: '' };

/** Unplanned spending (design page Budget): what a month's money went on
 *  without a plan, how that is changing, and what is worth planning. */
export function UnplannedScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useBudget(params.get('month'));
  const { now, month, walletName, categoryName } = data;
  const current = monthKeyOf(now);
  const preview = usePreview();
  const view = useMemo(() => unplannedView({ month, now, budget: data.budget, totals: data.totals, baskets: data.baskets, txs: data.txs }), [month, now, data.budget, data.totals, data.baskets, data.txs]);
  // A month ahead has nothing spent yet.
  const choices = useMemo(() => monthChoices(now, data.txs).filter((c) => c.month <= current), [now, data.txs, current]);
  const fields = useMemo(() => unplannedFields(view.rows, walletName, categoryName), [view.rows, walletName, categoryName]);
  const list = useListQuery({ listId: UNPLANNED_LIST_ID, fields, defaults: DEFAULTS });
  const shown = useQueried(view.rows, fields, list.query);
  const filtered = filterCount(list.query) > 0;
  const look: FieldLook = { icons: ICONS, now, money: amount };
  const [notNow, setNotNow] = useState(false);
  const [adding, setAdding] = useState<{ idea: PlanIdea; draft: ItemDraft } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const idea = notNow ? null : view.idea;

  const choose = (m: string) => router.replace(m === current ? '/budget/unplanned' : `/budget/unplanned?month=${m}`, { scroll: false });

  return (
    <div className={`container ${styles.page}`}>
      <header className={styles.header}>
        <PressLink href={month === current ? '/budget' : `/budget?month=${month}`} className={styles.back} aria-label="Back to Budget">
          <ArrowLeft size={20} aria-hidden />
        </PressLink>
        <h1 className={styles.h1}>Unplanned spending</h1>
      </header>

      {data.loading ? (
        <div className={styles.loading} aria-label="Loading unplanned spending" />
      ) : (
        <>
          <div className={styles.top}>
            <BudgetCard
              card={{ tone: 'dark', label: 'Spent without a plan', figure: view.total, rows: [], line: `${Math.round(view.share * 100)}% of what you spent`, share: view.share }}
              picker={<MonthPicker month={month} choices={choices} onChoose={choose} />}
            />
            <Figures figures={view.stats} />
          </div>
          <div className={styles.gap} aria-hidden />
          <div className={styles.body}>
            <div className={styles.side}>
              <MonthBars bars={view.bars} trend={view.trend} />
              {idea && (
                <PlanIdeaCard
                  idea={idea}
                  onAdd={() => setAdding({ idea, draft: { ...emptyItem(idea.walletId, idea.categoryId), name: idea.name, amount: String(Math.round(idea.total)) } })}
                  onNotNow={() => setNotNow(true)}
                />
              )}
            </div>
            <UnplannedRows
              rows={shown}
              walletName={walletName}
              categoryName={categoryName}
              tools={view.rows.length > 0 || filtered ? <AddFilter list={list} look={look} as="icon" /> : null}
              chips={
                filtered ? (
                  <div className={styles.chips}>
                    <FilterChips list={list} look={look} />
                    <PressButton className={styles.link} onClick={list.clearFilters}>
                      Clear
                    </PressButton>
                  </div>
                ) : null
              }
              empty={<p className={styles.muted}>{view.rows.length > 0 ? 'Nothing matches these filters.' : 'Nothing unplanned this month.'}</p>}
            />
          </div>
        </>
      )}

      {adding && (
        <BasketItemDialog
          open
          onClose={() => setAdding(null)}
          basket={{ id: adding.idea.basketId, name: adding.idea.basketName, flow: 'expense', fixed: true }}
          item={adding.draft}
          saved={null}
          categories={data.categories.filter((c) => c.type === 'Expense')}
          wallets={data.wallets.filter((w) => w.type !== 'Savings Account')}
          onDone={(m) => {
            setNotNow(true);
            setToast(preview ? `${m}. The preview keeps nothing.` : m);
          }}
        />
      )}
      <Toast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
