'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, MoreHorizontal, Plus, type LucideIcon } from 'lucide-react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { budgetView, monthChoices, useBudget } from '@/src/entities/Money';
import { BasketTiles, BudgetCard, DatedRows, Figures, Lessons, MoneyToMove, MonthPicker, WhereItGoes } from '@/src/widgets/BudgetMonth';
import { AnchoredMenu, IconButton, PressLink } from '@/src/shared/ui';
import styles from './Budget.module.css';

/** One row of the Budget menu: an icon, what it does, and a short note. */
function MenuLink({ icon: Icon, title, note, href }: { icon: LucideIcon; title: string; note: string; href: string }) {
  return (
    <PressLink role="menuitem" href={href} className={styles.menuItem}>
      <Icon size={18} aria-hidden className={styles.red} />
      <span className={styles.menuText}>
        <span>{title}</span>
        <span className={styles.menuNote}>{note}</span>
      </span>
    </PressLink>
  );
}

/** Budget (design page Budget): one month, built by itself from the
 *  baskets. The month sits on the card and can always be changed there. */
export function BudgetScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useBudget(params.get('month'));
  const { now, month } = data;
  const current = monthKeyOf(now);
  const view = useMemo(
    () => budgetView({ month, now, budget: data.budget, totals: data.totals, wallets: data.wallets, baskets: data.baskets, txs: data.txs, dates: data.dates }),
    [month, now, data.budget, data.totals, data.wallets, data.baskets, data.txs, data.dates],
  );
  const choices = useMemo(() => monthChoices(now, data.txs), [now, data.txs]);
  const [menu, setMenu] = useState(false);

  const choose = (m: string) => {
    router.replace(m === current ? '/budget' : `/budget?month=${m}`, { scroll: false });
  };

  const picker = <MonthPicker month={month} choices={choices} onChoose={choose} />;

  const ahead = view.when === 'next' || view.when === 'later';
  return (
    <div className={`container ${styles.page}`}>
      <header className={styles.header}>
        {month !== current && (
          <PressLink href="/budget" className={styles.back} aria-label="Back to this month">
            <ArrowLeft size={20} aria-hidden />
          </PressLink>
        )}
        <h1 className={styles.h1}>Budget</h1>
        <div className={styles.anchor}>
          <IconButton icon={MoreHorizontal} label="Budget menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
          <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Budget menu" align="end" className={styles.menu}>
            <MenuLink icon={Plus} title="New basket" note="Something that comes back" href="/baskets?new=1" />
            <MenuLink icon={AlertCircle} title="Unplanned spending" note="What you bought without a plan" href={`/budget/unplanned?month=${month}`} />
          </AnchoredMenu>
        </div>
      </header>

      {data.loading ? (
        <div className={styles.loading} aria-label="Loading the budget" />
      ) : (
        <div className={`${styles.layout} ${view.moves.length === 0 ? styles.noMoves : ''} ${view.when === 'past' ? styles.past : ''}`}>
          <div className={styles.card}>
            <BudgetCard card={view.card} picker={picker} />
          </div>
          <div className={styles.figures}>
            <Figures figures={view.figures} />
          </div>
          <div className={styles.chart}>
            <WhereItGoes chart={view.chart} />
          </div>
          <div className={styles.baskets}>
            <BasketTiles tiles={view.baskets} month={month} when={ahead ? 'ahead' : view.when === 'past' ? 'past' : 'this'} />
          </div>
          {view.moves.length > 0 && (
            <div className={styles.moves}>
              <MoneyToMove moves={view.moves} />
            </div>
          )}
          <div className={styles.dated}>
            <DatedRows list={view.dated} empty={view.when === 'past' ? 'Nothing unplanned this month.' : 'Nothing else is due this month.'} />
          </div>
          {view.lessons.length > 0 && (
            <div className={styles.lessons}>
              <Lessons lessons={view.lessons} month={month} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
