'use client';

import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeftRight, Check, Combine, Clock, Lock, LockOpen, MessageSquare, MoreHorizontal, Pencil, Undo2 } from 'lucide-react';
import { addMonths, monthKeyOf, type ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { basketCadenceOf } from '@/src/core/shared/budget/cadence';
import { oneTimeMonth } from '@/src/core/shared/budget/paidEarly';
import {
  amount,
  budgetItemView,
  coverSources,
  draftOfItem,
  leftTargets,
  monthChoices,
  monthWord,
  reopenBasketMonth,
  skipMonth,
  undoMoves,
  unskipMonth,
  useBudget,
  useWalletWriter,
  type BasketFlow,
  type BudgetCardView,
  type BudgetData,
  incomeHref,
  possiblePayments,
  suggestLinks,
} from '@/src/entities/Money';
import { BasketItemDialog } from '@/src/features/BasketItem';
import { ChangeMonthDialog, CloseBasketDialog, CoverDialog, JoinItemsDialog, MoveLeftDialog, useDone, WhyDialog } from '@/src/features/BudgetPlan';
import { LinkHint, LinkPaymentsDialog, useLinkPayments } from '@/src/features/LinkPayments';
import { dayMonthYear } from '@/src/shared/lib/dates';
import { AnchoredMenu, Button, ButtonLink, IconButton, PressButton } from '@/src/shared/ui';
import { BudgetCard, MonthPicker } from '@/src/widgets/BudgetMonth';
import { MenuRow, PageHead, plainChoices } from './parts';
import menuStyles from './Budget.module.css';
import styles from './Pages.module.css';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FLOW: Record<ItemMonth['type'], BasketFlow> = { Expense: 'expense', Income: 'income', Savings: 'savings', Transfer: 'transfer' };
const DONE_WORD: Record<ItemMonth['type'], string> = { Expense: 'Spent', Income: 'Received', Savings: 'Saved', Transfer: 'Moved' };
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

type Form = 'cover' | 'why' | 'left' | 'change' | 'close' | 'edit' | 'join' | null;

/** One basket item in one month (design page Budget, section 5). */
export function ItemScreen({ basketId, itemId }: { basketId: string; itemId: string }) {
  const params = useSearchParams();
  const data = useBudget(params.get('month'));
  const source = data.items[basketId]?.find((i) => i.id === itemId) ?? null;
  const basket = data.buckets.find((b) => b.id === basketId) ?? null;
  if (data.loading)
    return (
      <div className={`container ${styles.page}`}>
        <div className={styles.loading} aria-label="Loading the item" />
      </div>
    );
  if (!source || !basket)
    return (
      <div className={`container ${styles.page}`}>
        <PageHead title="Item not found" sub="It may have been deleted." back="/baskets" backLabel="Back to Baskets" />
      </div>
    );
  return <Item data={data} source={source} basket={basket} />;
}

function Item({ data, source, basket }: { data: BudgetData; source: BudgetData['items'][string][number]; basket: BudgetData['buckets'][number] }) {
  const router = useRouter();
  const { now, month, budget, totals, walletName } = data;
  const current = monthKeyOf(now);
  const word = monthWord(month);
  const item = budget.items.find((i) => i.itemId === source.id && i.bucketId === basket.id) ?? null;
  const group = budget.buckets.find((g) => g.bucketId === basket.id) ?? null;
  const view = useMemo(() => (item ? budgetItemView({ item, budget, moves: data.moves, notes: data.notes, now, dates: data.dates, walletName }) : null), [item, budget, data.moves, data.notes, now, data.dates, walletName]);
  const { run, busy } = useWalletWriter();
  const { done, toast } = useDone();
  const [menu, setMenu] = useState(false);
  const [form, setForm] = useState<Form>(null);
  const [finding, setFinding] = useState(false);
  const { link, busy: linking } = useLinkPayments(done);
  const match = useMemo(() => suggestLinks(budget, data.entries.transactions, { itemId: source.id })[0] ?? null, [budget, data.entries, source.id]);
  const type = item?.type ?? ((basket.type ?? 'Expense') as ItemMonth['type']);
  const flow = FLOW[type];
  const skipped = !item && (source.excludedMonths ?? []).includes(month);
  const others = useMemo(() => (data.items[basket.id] ?? []).filter((i) => i.id !== source.id).map((i) => ({ id: i.id, name: i.name })), [data.items, basket.id, source.id]);

  // This month's entries; before anything is recorded, the ones from the months before it.
  const { rows, earlier, usual } = useMemo(() => {
    const ids = new Set(item?.transactionIds ?? []);
    const mine = data.txs.filter((t) => t.itemId === source.id || ids.has(t.id));
    const moved = data.transfers.filter((t) => t.itemId === source.id).map((t) => ({ id: t.id, date: t.date, month, name: source.name, amount: t.amount, walletId: t.fromId }));
    // A one-time item's payments are all its own, whenever they were made (James, 30 December 2026).
    const oneTime = oneTimeMonth(source as never, basket as never) !== null;
    const here = [...(oneTime ? mine : mine.filter((t) => t.month === month)), ...moved].sort((a, b) => b.date.getTime() - a.date.getTime());
    const before = mine.filter((t) => t.month < month && t.month >= addMonths(month, -5)).sort((a, b) => b.date.getTime() - a.date.getTime());
    const byMonth = new Map<string, number>();
    for (const t of before) byMonth.set(t.month, (byMonth.get(t.month) ?? 0) + t.amount);
    const average = byMonth.size ? [...byMonth.values()].reduce((s, n) => s + n, 0) / byMonth.size : null;
    return { rows: here.length ? here : before.slice(0, 5), earlier: here.length === 0 && before.length > 0, usual: average };
  }, [data.txs, data.transfers, item, source, basket, month]);

  const closeMenu = (next: Form) => {
    setMenu(false);
    setForm(next);
  };
  const undo = (message: string, write: (uid: string) => Promise<void>, back?: (uid: string) => Promise<void>) => async () => {
    setMenu(false);
    const { ok } = await run(write);
    if (ok) done(message, back);
    else done('That did not work. Try again.');
  };

  const fundedBy = (item?.funding ?? []).map((f) => budget.items.find((i) => i.itemId === f.lineId)?.name).filter(Boolean);
  const walletId = type === 'Income' ? (source.toAccountId ?? source.accountId) : source.accountId;
  const due = item?.dueDates.length ? item.dueDates : item?.due ? [item.due] : (data.dates.get(source.id) ?? []);
  const regular = data.baskets.find((b) => b.id === basket.id)?.regular !== false && Boolean(item?.recurring);
  const monthly = regular && due.length === 1 && basketCadenceOf(basket as Parameters<typeof basketCadenceOf>[0]) === 'Monthly';
  const card: BudgetCardView = view
    ? {
        tone: 'brand',
        label: view.label,
        figure: view.figure,
        rows:
          view.state === 'due'
            ? [{ label: DONE_WORD[type] === 'Spent' ? 'Paid' : DONE_WORD[type], value: view.actual }, ...(usual !== null ? [{ label: 'Usually', value: usual }] : [{ label: 'Planned', value: view.planned }])]
            : [
                { label: 'Planned', value: view.planned },
                { label: DONE_WORD[type], value: view.actual },
              ],
        line: null,
        share: null,
      }
    : { tone: 'graphite', label: skipped ? `Skipped in ${word}` : `Not in ${word}`, figure: 0, rows: [], line: skipped ? 'It comes back the next month.' : 'Nothing is planned for it this month.', share: null };
  const payHref = (() => {
    if (!item || !view || view.left <= 0.5 || item.closed || month !== current) return null;
    if (type === 'Savings' || type === 'Transfer') return '/budget/moves';
    const q = new URLSearchParams({ type: flow, basket: basket.id, item: source.id, amount: String(Math.round(view.left)) });
    if (walletId) q.set('wallet', walletId);
    return `/new?${q.toString()}`;
  })();
  const payWord = type === 'Income' ? 'It came in' : type === 'Expense' ? 'Pay' : 'Record a move';
  const ref = item && view ? { bucketId: item.bucketId, itemId: item.itemId, month, name: item.name, planned: view.planned, over: view.over, toCover: view.toCover, left: view.left, walletName: walletName(item.accountId) } : null;
  const canEditMonth = Boolean(item && !item.closed && month >= current);
  const href = (m: string) => `/budget/${encodeURIComponent(basket.id)}/${encodeURIComponent(source.id)}${m === current ? '' : `?month=${m}`}`;

  return (
    <div className={`container ${styles.page}`}>
      <PageHead
        title={source.name}
        sub={`${basket.name}, ${monthWord(month, true)}`}
        back={`/baskets/${encodeURIComponent(basket.id)}${month === current ? '' : `?month=${month}`}`}
        backLabel={`Back to ${basket.name}`}
        tools={
          <div className={menuStyles.anchor}>
            <IconButton icon={MoreHorizontal} label="Item menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} />
            <AnchoredMenu open={menu} onClose={() => setMenu(false)} label="Item menu" align="end" className={menuStyles.menu}>
              {payHref && <MenuRow icon={Check} title={payWord} href={payHref} />}
              {canEditMonth && <MenuRow icon={Pencil} title={`Change ${word}'s amount`} note="Only this month, or from now on" onClick={() => closeMenu('change')} />}
              {canEditMonth && regular && item && item.actual < 0.5 && (
                <MenuRow
                  icon={Clock}
                  title={`Skip ${word}`}
                  note={`It comes back in ${monthWord(addMonths(month, 1))}`}
                  onClick={undo(
                    `${source.name} skipped in ${word}`,
                    (uid) => skipMonth(uid, basket.id, [source.id], month),
                    (uid) => unskipMonth(uid, basket.id, [source.id], month),
                  )}
                />
              )}
              {skipped && <MenuRow icon={Undo2} title={`Bring it back in ${word}`} onClick={undo(`${source.name} is back in ${word}`, (uid) => unskipMonth(uid, basket.id, [source.id], month))} />}
              {group && !group.closed && month <= current && <MenuRow icon={Lock} title={`Close ${basket.name} for ${word}`} note="With how it went" onClick={() => closeMenu('close')} />}
              {group?.closed && <MenuRow icon={LockOpen} title={`Open ${basket.name} again`} note={`It was closed for ${word}`} onClick={undo(`${basket.name} is open again`, (uid) => reopenBasketMonth(uid, basket.id, month))} />}
              <MenuRow icon={Pencil} title="Edit item" note={regular ? 'Every month' : 'Name, amount, date and wallet'} onClick={() => closeMenu('edit')} />
              {others.length > 0 && <MenuRow icon={Combine} title="Join with another item" note="When two items are the same payment" onClick={() => closeMenu('join')} />}
            </AnchoredMenu>
          </div>
        }
      />
      <div className={styles.columns}>
        <div className={styles.side}>
          <BudgetCard card={card} picker={<MonthPicker month={month} choices={plainChoices(monthChoices(now, data.txs), now)} onChoose={(m) => router.replace(href(m), { scroll: false })} />} />
          {type === 'Expense' && item && month <= current && !item.closed && (match || item.actual < item.planned - 0.5) && <LinkHint match={match} busy={linking} onLink={(m) => void link([m])} onFind={() => setFinding(true)} />}
          {view?.state === 'over' && (view.toCover > 0.5 || !view.note) && (
            <div className={styles.actions}>
              {view.toCover > 0.5 && (
                <Button variant="accent" onClick={() => setForm('cover')}>
                  <ArrowLeftRight size={18} aria-hidden />
                  Cover it from other baskets
                </Button>
              )}
              {!view.note && (
                <Button variant="secondary" onClick={() => setForm('why')}>
                  <MessageSquare size={18} aria-hidden />
                  Say why it happened
                </Button>
              )}
              {view.basketHasRoom && <p className={styles.hint}>The rest of {basket.name} makes up for it, so there is nothing to cover.</p>}
            </div>
          )}
          {view && (view.state === 'left' || view.state === 'closed') && view.left > 0.5 && type === 'Expense' && (
            <div className={styles.actions}>
              <Button variant="accent" onClick={() => setForm('left')}>
                <ArrowLeftRight size={18} aria-hidden />
                Move what is left
              </Button>
              <p className={styles.hint}>
                If you leave it, it stays in {basket.name} for {word}. Nothing moves on its own.
              </p>
            </div>
          )}
          {view?.state === 'due' && payHref && (
            <ButtonLink variant="accent" href={payHref}>
              {payWord}
            </ButtonLink>
          )}
          {skipped && (
            <Button variant="secondary" loading={busy} onClick={undo(`${source.name} is back in ${word}`, (uid) => unskipMonth(uid, basket.id, [source.id], month))}>
              Bring it back in {word}
            </Button>
          )}
          {view && view.moves.length > 0 && (
            <section aria-labelledby="money-moved">
              <h2 id="money-moved" className={styles.h2}>
                Money moved
              </h2>
              <ul>
                {view.moves.map((m) => (
                  <li key={m.id} className={styles.row}>
                    <span className={styles.rowIcon} aria-hidden>
                      <ArrowLeftRight size={18} />
                    </span>
                    <span className={styles.rowText}>
                      <span className={styles.rowName}>{m.title}</span>
                      <span className={styles.muted}>{m.detail}</span>
                    </span>
                    <PressButton className={styles.link} disabled={busy} aria-label={`Undo ${m.title}`} onClick={undo(`${m.title} undone`, (uid) => undoMoves(uid, [m.id]))}>
                      Undo
                    </PressButton>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {view?.noteText && (
            <section className={styles.why} aria-labelledby="why">
              <div className={styles.sectionHead}>
                <h2 id="why">Why it happened</h2>
                <PressButton className={styles.link} onClick={() => setForm('why')}>
                  Change
                </PressButton>
              </div>
              <p className={styles.muted}>{view.noteText}</p>
            </section>
          )}
          {group?.closed && (
            <section className={styles.why} aria-labelledby="closed">
              <h2 id="closed">Closed for {word}</h2>
              {group.closed.note && <p className={styles.muted}>{group.closed.note}</p>}
            </section>
          )}
          {type === 'Income' && item && (
            <ButtonLink variant="secondary" href={incomeHref(source.id, month === current ? null : month)}>
              See what it pays for
            </ButtonLink>
          )}
          <dl className={styles.facts}>
            {type !== 'Income' && (
              <div>
                <dt>Paid from income</dt>
                <dd>
                  <Link href={month === current ? '/income' : `/income?month=${month}`} className={styles.link}>
                    {fundedBy.join(', ') || 'Not said'}
                  </Link>
                </dd>
              </div>
            )}
            <div>
              <dt>{type === 'Income' ? 'Goes into' : 'Paid from wallet'}</dt>
              <dd>{walletName(walletId) || 'No wallet'}</dd>
            </div>
            {due.length > 0 && (
              <div>
                <dt>{type === 'Income' ? 'Expected' : 'Due'}</dt>
                <dd>{monthly ? `The ${ordinal(due[0].getDate())} of every month` : due.map((d) => `${d.getDate()} ${word.slice(0, 3)}`).join(', ')}</dd>
              </div>
            )}
          </dl>
        </div>
        <div className={styles.main}>
          {view?.chip && (
            <span className={styles.chip}>
              <Check size={14} aria-hidden />
              {view.chip}
            </span>
          )}
          <section aria-labelledby="item-transactions">
            <div className={styles.sectionHead}>
              <h2 id="item-transactions" className={styles.h2}>
                {earlier ? 'Before this' : 'Transactions'}
              </h2>
              <Link href="/transactions" className={styles.link}>
                See all
              </Link>
            </div>
            {rows.length === 0 ? (
              <p className={styles.muted}>Nothing recorded yet.</p>
            ) : (
              <ul>
                {rows.map((t) => (
                  <li key={t.id}>
                    <Link href={`/transactions/${encodeURIComponent(t.id)}`} className={styles.row} aria-label={`${t.name}, ${amount(t.amount)} FCFA, ${dayMonthYear(t.date)}`}>
                      <span className={styles.tile}>
                        <span className={styles.tileDay}>{t.date.getDate()}</span>
                        <span className={styles.tileWord}>{earlier ? monthWord(t.month).slice(0, 3) : WEEKDAY[t.date.getDay()]}</span>
                      </span>
                      <span className={styles.rowText}>
                        <span className={styles.rowName}>{t.name}</span>
                        <span className={styles.muted}>{walletName(t.walletId)}</span>
                      </span>
                      <span className={styles.rowAmount}>{amount(t.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {finding && item && (
        <LinkPaymentsDialog
          onClose={() => setFinding(false)}
          title="Link a payment"
          lead={`Which payment was for ${source.name}? ${amount(item.planned)} is planned.`}
          matches={possiblePayments(budget, data.entries.transactions, source.id)}
          walletName={walletName}
          onDone={done}
        />
      )}
      {form === 'join' && <JoinItemsDialog onClose={() => setForm(null)} basket={{ id: basket.id, name: basket.name }} keep={{ id: source.id, name: source.name }} others={others} onDone={done} />}
      {form === 'cover' && ref && <CoverDialog onClose={() => setForm(null)} item={ref} sources={coverSources(budget, totals.leftToPlan, basket.id)} onDone={done} />}
      {form === 'why' && ref && <WhyDialog onClose={() => setForm(null)} item={ref} saved={view?.note ?? null} onDone={done} />}
      {form === 'left' && ref && item && <MoveLeftDialog onClose={() => setForm(null)} item={ref} targets={leftTargets(item, budget, data.baskets, walletName)} onDone={done} />}
      {form === 'change' && item && group && (
        <ChangeMonthDialog
          onClose={() => setForm(null)}
          item={{ bucketId: item.bucketId, bucketName: basket.name, itemId: item.itemId, month, name: item.name, due: item.due, recurring: item.recurring, occurrences: item.occurrences, planned: item.planned, currency: source.currency ?? basket.currency ?? 'XAF' }}
          basketPlanned={group.planned}
          notPlanned={totals.leftToPlan}
          income={type === 'Income'}
          onDone={done}
        />
      )}
      {form === 'close' && group && <CloseBasketDialog onClose={() => setForm(null)} basket={{ id: basket.id, name: basket.name, planned: group.available, paid: group.actual }} month={month} onDone={done} />}
      {form === 'edit' && (
        <BasketItemDialog
          open
          onClose={() => setForm(null)}
          basket={{ id: basket.id, name: basket.name, flow, fixed: regular, cadence: basket as CadenceBasket }}
          item={draftOfItem(source)}
          saved={source}
          categories={data.categories.filter((c) => c.type === (type === 'Transfer' ? 'Expense' : type))}
          wallets={data.wallets.filter((w) => type !== 'Expense' || w.type !== 'Savings Account')}
          onDone={(m) => done(m)}
        />
      )}
      {toast}
    </div>
  );
}
