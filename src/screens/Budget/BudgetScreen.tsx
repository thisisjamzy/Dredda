'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowDownLeft, ArrowLeft, CalendarPlus, Download, MoreHorizontal, Plus } from 'lucide-react';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import {
  amount,
  budgetView,
  countOnWallet,
  fitWays,
  monthChoices,
  monthWord,
  moveItemToMonth,
  oneTimeBasket,
  planPlaces,
  skipMonth,
  undoMoves,
  unskipMonth,
  useBaskets,
  useBudget,
  useWalletWriter,
  type FitWay,
} from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { OneTimeDialog, PlanLeftDialog, useDone, type Done } from '@/src/features/BudgetPlan';
import { ShareDialog } from '@/src/features/ShareEntries';
import { usePreview } from '@/src/shared/lib/usePreview';
import { BasketTiles, BudgetCard, DatedRows, Figures, FitWays, Lessons, MoneyToMove, MonthPicker, WhereItGoes } from '@/src/widgets/BudgetMonth';
import { AnchoredMenu, IconButton, PressLink } from '@/src/shared/ui';
import { MenuRow } from './parts';
import styles from './Budget.module.css';

type Data = ReturnType<typeof useBudget>;

/** Plan what is left, once next month and the savings targets are known: the first split comes from them. */
function PlanLeft({ data, onClose, onDone }: { data: Data; onClose: () => void; onDone: Done }) {
  const next = useBudget(addMonths(data.month, 1));
  const baskets = useBaskets();
  if (next.loading || baskets.loading || data.totals.leftToPlan <= 0.5) return null;
  const { suggested, others } = planPlaces({ budget: data.budget, next: next.budget, nextMoves: next.moves, baskets: data.baskets, plans: baskets.plans });
  return <PlanLeftDialog onClose={onClose} month={data.month} total={data.totals.leftToPlan} suggested={suggested} others={others} onDone={onDone} />;
}

/** Share or print, with its own month. */
function ShareBudget({ month: start, months, onClose }: { month: string; months: { value: string; label: string }[]; onClose: () => void }) {
  const [month, setMonth] = useState(start);
  const data = useBudget(month);
  const { user } = useFirebaseUser();
  const preview = usePreview();
  return (
    <ShareDialog
      open
      onClose={onClose}
      owner={preview ? 'Ama' : firstName(user?.displayName ?? '')}
      now={data.now}
      what={{ kind: 'budget', month, months, onMonth: setMonth, budget: data.budget, totals: data.totals, loading: data.loading, walletName: data.walletName }}
    />
  );
}

/** Ways to make a month ahead fit, from what the wallets should have left when this month ends. */
function MakeItFit({ data, onDone }: { data: Data; onDone: Done }) {
  const current = useBudget(null);
  const { run, busy } = useWalletWriter();
  if (current.loading) return null;
  const { month } = data;
  const word = monthWord(month);
  const ways = fitWays({ budget: data.budget, totals: data.totals, baskets: data.baskets, wallets: data.wallets, current: current.budget, moves: data.moves });
  if (!ways.length) return null;
  const use = async (w: FitWay) => {
    const { ok, value } = await run(async (uid, ctx) => {
      if (w.kind === 'wallet') return countOnWallet(uid, w.walletId, month, w.amount, w.places, ctx);
      if (w.kind === 'later') await moveItemToMonth(uid, w.bucketId, w.itemId, w.month);
      else await skipMonth(uid, w.bucketId, w.itemIds, month);
      return [];
    });
    if (!ok) return onDone('That did not work. Try again.');
    if (w.kind === 'wallet') onDone(`${amount(w.amount)} counted for ${word}`, (uid) => undoMoves(uid, value ?? []));
    else if (w.kind === 'later') onDone(`${w.itemName} moved to ${monthWord(w.month)}`, (uid) => moveItemToMonth(uid, w.bucketId, w.itemId, month));
    else onDone(`${w.basketName} paused for ${word}`, (uid) => unskipMonth(uid, w.bucketId, w.itemIds, month));
  };
  return <FitWays ways={ways} busy={busy} onUse={use} />;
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
    () => budgetView({ month, now, budget: data.budget, totals: data.totals, wallets: data.wallets, baskets: data.baskets, txs: data.txs, dates: data.dates, moves: data.moves, transfers: data.transfers, resolutions: data.resolutions }),
    [month, now, data.budget, data.totals, data.wallets, data.baskets, data.txs, data.dates, data.moves, data.transfers, data.resolutions],
  );
  const choices = useMemo(() => monthChoices(now, data.txs), [now, data.txs]);
  const [menu, setMenu] = useState(false);
  const [form, setForm] = useState<'once' | 'share' | null>(null);
  const { done, toast } = useDone();
  // "Plan it" is a link, so it can be opened from the income plan too.
  const planning = params.get('plan') === '1' && month >= current;
  const openForm = (f: 'once' | 'share') => {
    setMenu(false);
    setForm(f);
  };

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
        <PressLink href={month === current ? '/income' : `/income?month=${month}`} className={styles.income}>
          <ArrowDownLeft size={18} aria-hidden />
          <span className={styles.incomePlan}>Plan income</span>
          <span className={styles.incomeWord}>Income</span>
        </PressLink>
        <div className={styles.anchor}>
          <IconButton icon={MoreHorizontal} label="Budget menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
          <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Budget menu" align="end" className={styles.menu}>
            {month >= current && <MenuRow icon={CalendarPlus} title="Add a one-time expense" note={month === current ? 'Something for this month only' : `Something for ${monthWord(month)} only`} onClick={() => openForm('once')} />}
            <MenuRow icon={Plus} title="New basket" note="Something that comes back" href="/baskets?new=1" />
            <MenuRow icon={AlertCircle} title="Unplanned spending" note="What you bought without a plan" href={`/budget/unplanned?month=${month}`} />
            <MenuRow icon={Download} title="Export as PDF" note="Every budget line, to send or print" onClick={() => openForm('share')} />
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
            {ahead && <MakeItFit data={data} onDone={done} />}
            <BasketTiles tiles={view.baskets} month={month} when={ahead ? 'ahead' : view.when === 'past' ? 'past' : 'this'} />
          </div>
          {view.moves.length > 0 && (
            <div className={styles.moves}>
              <MoneyToMove moves={view.moves} seeAll={`/budget/moves${month === current ? '' : `?month=${month}`}`} />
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

      {planning && !data.loading && <PlanLeft data={data} onClose={() => choose(month)} onDone={done} />}
      {form === 'once' && (
        <OneTimeDialog
          onClose={() => setForm(null)}
          month={month}
          now={now}
          basket={oneTimeBasket(data.buckets)}
          categories={data.categories.filter((c) => c.type === 'Expense')}
          wallets={data.wallets.filter((w) => w.type !== 'Savings Account')}
          onDone={done}
        />
      )}
      {form === 'share' && <ShareBudget month={month} months={choices.map((c) => ({ value: c.month, label: c.label }))} onClose={() => setForm(null)} />}
      {toast}
    </div>
  );
}
