'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CalendarClock, CalendarDays, Check, ChevronLeft, List, Lock, LockOpen, MoreHorizontal, Pencil, Plus, Share2, Tag, Wallet, BarChart3, type LucideIcon } from 'lucide-react';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import { amount, basketActionHref, DEBT_BASKET_ID, basketItemFields, BASKET_ITEMS_LIST_ID, basketPage, draftOfItem, emptyItem, everyItem, handOverBasketDelete, movable, skippedIn, incomeHref, monthWord, orderRows, reopenBasketMonth, inSections, sectionOf, usePace, useBaskets, useWalletWriter, type BasketPlan, type ItemDraft, type PlanRow, type SkippedItem } from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { AddFilter, FilterChips, type FieldLook } from '@/src/features/SortAndFilter';
import { BasketItemDialog } from '@/src/features/BasketItem';
import { BringBackDialog, CloseBasketDialog, MoveDatesDialog, useDone, type MoveRow } from '@/src/features/BudgetPlan';
import { EditBasketDialog } from '@/src/features/EditBasket';
import { ShareDialog } from '@/src/features/ShareEntries';
import { usePreview } from '@/src/shared/lib/usePreview';
import { DebtMonth } from '@/src/widgets/DebtMonth';
import { BasketCard, BasketItems, BasketStats, EveryItem, SkippedItems } from '@/src/widgets/BasketDetail';
import { AnchoredMenu, IconButton, PressButton, PressLink, Toast } from '@/src/shared/ui';
import styles from './Basket.module.css';

const ICONS: Record<string, LucideIcon> = { status: Check, category: Tag, wallet: Wallet, amount: BarChart3, name: Pencil };
const ITEM_DEFAULTS = { filters: [], advanced: null, sorts: [], search: '' };

/** Inside a basket (design page Baskets, section 2): the whole basket on its
 *  card, its figures, and its items. The month and the filters live in the
 *  three-dot menu and by Items. */
export function BasketScreen({ id }: { id: string }) {
  const data = useBaskets();
  const plan = data.plans.find((p) => p.id === id) ?? null;
  const router = useRouter();
  const params = useSearchParams();
  // A basket holding one income is that income: the same page as in Income. "Open its basket" there still comes here.
  const items = data.itemSources[id] ?? [];
  const only = plan?.flow === 'income' && items.length === 1 && params.get('basket') !== '1' ? items[0].id : null;
  const month = params.get('month');
  useEffect(() => {
    if (!data.loading && only) router.replace(incomeHref(only, month));
  }, [data.loading, only, month, router]);
  // The managed Debt repayments basket has its own page (issue 26).
  if (id === DEBT_BASKET_ID) return <DebtMonth month={month} from={params.get('from')} />;
  if (data.loading || only) return <div className={`container ${styles.page}`} aria-label="Loading the basket" />;
  if (!plan)
    return (
      <div className={`container ${styles.page}`}>
        <h1 className={styles.h1}>Basket not found</h1>
        <p className={styles.muted}>It may have been deleted.</p>
        <PressLink href="/baskets" className={styles.link}>
          Back to Baskets
        </PressLink>
      </div>
    );
  return <Basket plan={plan} data={data} />;
}

/** One row of the basket menu: an icon, what it does, and a short note. */
function MenuItem({ icon: Icon, title, note, onClick }: { icon: LucideIcon; title: string; note: string; onClick: () => void }) {
  return (
    <PressButton role="menuitem" className={styles.menuItem} onClick={onClick}>
      <Icon size={18} aria-hidden className={styles.red} />
      <span className={styles.menuText}>
        <span>{title}</span>
        <span className={styles.menuNote}>{note}</span>
      </span>
    </PressButton>
  );
}

type MenuView = 'main' | 'months' | null;

function Basket({ plan, data }: { plan: BasketPlan; data: ReturnType<typeof useBaskets> }) {
  const router = useRouter();
  const params = useSearchParams();
  const { now, wallets, categoryName } = data;
  const current = monthKeyOf(now);
  const asked = params.get('month');
  const month = asked && /^\d{4}-\d{2}$/.test(asked) ? asked : current;
  const view = useMemo(() => basketPage(plan, month, now, wallets), [plan, month, now, wallets]);
  const [menu, setMenu] = useState<MenuView>(null);
  const [item, setItem] = useState<{ draft: ItemDraft; saved: Parameters<typeof BasketItemDialog>[0]['saved'] } | null>(null);
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  // Every item across months, and a skipped item to bring back (James, 26 December 2026).
  const [every, setEvery] = useState(false);
  const [back, setBack] = useState<SkippedItem | null>(null);
  const [moving, setMoving] = useState(false);
  const { done, toast: doneToast } = useDone();
  const { run } = useWalletWriter();
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const owner = preview ? 'Ama' : firstName(user?.displayName ?? '');
  const source = data.sources.find((b) => b.id === plan.id) ?? null;
  const bucket = data.buckets.find((b) => b.id === plan.id) ?? null;
  const closed = Boolean((bucket ?? source)?.closedMonths?.[month]);
  const monthLabel = monthWord(month);
  const savedItems = useMemo(() => data.itemSources[plan.id] ?? [], [data.itemSources, plan.id]);
  const itemCategories = data.categories.filter((c) => c.type === (plan.flow === 'income' ? 'Income' : plan.flow === 'savings' ? 'Savings' : 'Expense'));
  const itemWallets = wallets.filter((w) => (plan.flow === 'expense' ? !w.savings : true));

  const openItem = (r: PlanRow | null) => {
    if (!r) {
      setItem({ draft: { ...emptyItem(plan.walletId), due: '' }, saved: null });
      return;
    }
    const saved = savedItems.find((i) => i.id === r.itemId);
    if (!saved) return;
    setItem({ draft: draftOfItem(saved), saved });
  };
  // An item opens on its own month; one with no month yet goes straight to its form.
  const openRow = (r: PlanRow) => {
    const m = view.wholeBasket ? (r.due ? monthKeyOf(r.due) : r.paidOn ? monthKeyOf(r.paidOn) : null) : month;
    if (!m) return openItem(r);
    if (plan.flow === 'income') return router.push(incomeHref(r.itemId, m === current ? null : m));
    router.push(`/budget/${encodeURIComponent(plan.id)}/${encodeURIComponent(r.itemId)}${m === current ? '' : `?month=${m}`}`);
  };
  const walletName = (wid: string | null) => wallets.find((w) => w.id === wid)?.name ?? '';
  const skipped = useMemo(() => (view.wholeBasket ? [] : skippedIn(savedItems, month, source)), [view.wholeBasket, savedItems, month, source]);
  const everyRows = useMemo(() => everyItem(plan, savedItems, [-2, -1, 0, 1].map((k) => addMonths(month, k)), month), [plan, savedItems, month]);
  // An item's own page, on the month being looked at.
  const openItemPage = (itemId: string) => {
    if (plan.flow === 'income') return router.push(incomeHref(itemId, month === current ? null : month));
    router.push(`/budget/${encodeURIComponent(plan.id)}/${encodeURIComponent(itemId)}${month === current ? '' : `?month=${month}`}`);
  };
  // The month's items, for Move dates (James, 27 December 2026).
  const moveRows = useMemo((): MoveRow[] => {
    const rows = plan.rows[month] ?? [];
    return savedItems.flatMap((i) => {
      const mine = rows.filter((x) => x.itemId === i.id);
      if (!mine.length) return [];
      return [{ item: i, due: mine.find((x) => x.due)?.due ?? null, planned: mine.reduce((t, x) => t + x.amount, 0), paid: mine.every((x) => x.done), movable: movable(i, month, source) }];
    });
  }, [plan.rows, month, savedItems, source]);
  const backItem = back ? (savedItems.find((i) => i.id === back.itemId) ?? null) : null;

  const fields = useMemo(() => basketItemFields(view.rows, categoryName, walletName), [view.rows, categoryName, wallets]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useListQuery({ listId: BASKET_ITEMS_LIST_ID, fields, defaults: ITEM_DEFAULTS });
  const shown = useQueried(view.rows, fields, list.query);
  const filtered = filterCount(list.query) > 0;
  const kinds = useMemo(() => new Map(savedItems.map((i) => [i.id, i as Parameters<typeof sectionOf>[0]])), [savedItems]);
  const pace = usePace(plan.id, month);
  const look: FieldLook = { icons: ICONS, now, money: amount };

  const chooseMonth = (m: string) => {
    setMenu(null);
    const query = new URLSearchParams({ ...(params.get('basket') === '1' ? { basket: '1' } : {}), ...(m === current ? {} : { month: m }) }).toString();
    router.replace(`/baskets/${encodeURIComponent(plan.id)}${query ? `?${query}` : ''}`, { scroll: false });
  };

  return (
    <div className={`container ${styles.page}`}>
      <header className={styles.header}>
        <PressLink href="/baskets" className={styles.back} aria-label="Back to Baskets">
          <ArrowLeft size={20} aria-hidden />
        </PressLink>
        <div className={styles.titles}>
          <div className={styles.titleRow}>
            <h1 className={styles.h1}>{view.title}</h1>
            <div className={styles.anchor}>
              <IconButton icon={MoreHorizontal} label="Basket menu" aria-haspopup="menu" aria-expanded={menu !== null} onClick={() => setMenu((m) => (m ? null : 'main'))} />
              <AnchoredMenu open={menu !== null} onClose={() => setMenu(null)} label={menu === 'months' ? 'Choose a month' : 'Basket menu'} className={styles.menu}>
                {menu === 'months' ? (
                  <>
                    <PressButton className={styles.menuBack} onClick={() => setMenu('main')}>
                      <ChevronLeft size={18} aria-hidden />
                      See one month
                    </PressButton>
                    {view.months.map((m) => (
                      <PressButton key={m.month} role="menuitemradio" aria-checked={m.month === month} className={`${styles.menuItem} ${m.month === month ? styles.menuOn : ''}`} onClick={() => chooseMonth(m.month)}>
                        <span className={styles.menuText}>
                          <span>{m.label}</span>
                          <span className={styles.menuNote}>{m.note}</span>
                        </span>
                        {m.month === month && <Check size={18} aria-hidden className={styles.red} />}
                      </PressButton>
                    ))}
                  </>
                ) : (
                  <>
                    <MenuItem
                      icon={Pencil}
                      title="Edit basket"
                      note="Name, wallet, dates, or delete it"
                      onClick={() => {
                        setMenu(null);
                        setEditing(true);
                      }}
                    />
                    <MenuItem
                      icon={List}
                      title={every ? `Back to ${monthLabel}` : 'Every item'}
                      note={every ? 'Items and totals for one month' : 'Across months, skipped ones too'}
                      onClick={() => {
                        setMenu(null);
                        setEvery((e) => !e);
                      }}
                    />
                    {!view.wholeBasket && moveRows.length > 0 && !closed && (
                      <MenuItem
                        icon={CalendarClock}
                        title="Move dates"
                        note="All items or the ones you choose"
                        onClick={() => {
                          setMenu(null);
                          setMoving(true);
                        }}
                      />
                    )}
                    {!view.wholeBasket && view.months.length > 0 && <MenuItem icon={CalendarDays} title="See one month" note="Items and totals for one month" onClick={() => setMenu('months')} />}
                    <MenuItem
                      icon={Share2}
                      title="Share or print"
                      note="A receipt you can send or save"
                      onClick={() => {
                        setMenu(null);
                        setSharing(true);
                      }}
                    />
                    {!view.wholeBasket && month <= current && !closed && (
                      <MenuItem
                        icon={Lock}
                        title={`Close for ${monthLabel}`}
                        note="With how it went"
                        onClick={() => {
                          setMenu(null);
                          setClosing(true);
                        }}
                      />
                    )}
                    {!view.wholeBasket && closed && (
                      <MenuItem
                        icon={LockOpen}
                        title={`Open ${monthLabel} again`}
                        note="It was closed"
                        onClick={async () => {
                          setMenu(null);
                          const { ok } = await run((uid) => reopenBasketMonth(uid, plan.id, month));
                          done(ok ? `${plan.name} is open again for ${monthLabel}` : 'That did not work. Try again.');
                        }}
                      />
                    )}
                  </>
                )}
              </AnchoredMenu>
            </div>
          </div>
          <p className={styles.line}>
            {view.line}
            {source?.investment && ', investment basket'}
            {!view.wholeBasket && month !== current && <span className={styles.monthTag}>, showing {view.months.find((m) => m.month === month)?.label ?? month}</span>}
          </p>
        </div>
      </header>

      <div className={styles.top}>
        <BasketCard card={view.card} />
        <BasketStats stats={view.stats} />
      </div>

      <div className={styles.gap} aria-hidden />

      {every ? (
        <EveryItem
          rows={everyRows}
          current={month}
          onOpen={openItemPage}
          tools={
            <PressButton className={styles.link} onClick={() => setEvery(false)}>
              Back to {monthLabel}
            </PressButton>
          }
        />
      ) : (
        <>
          <BasketItems
            rows={shown}
            sections={view.wholeBasket ? undefined : inSections(shown, kinds)}
            pace={pace}
            flow={plan.flow}
            wholeBasket={view.wholeBasket}
            categoryName={categoryName}
            walletName={walletName}
            actionHref={(r) => (month > current || closed ? null : basketActionHref(plan, r, now))}
            onOpen={openRow}
            tools={
              <>
                {view.rows.length > 0 && <AddFilter list={list} look={look} as="icon" />}
                <IconButton icon={Plus} label="Add an item" tone="accent" onClick={() => openItem(null)} />
              </>
            }
            empty={
              filtered ? (
                <p className={styles.muted}>
                  No items match these filters.{' '}
                  <PressButton className={styles.link} onClick={list.clearFilters}>
                    Clear them
                  </PressButton>
                </p>
              ) : (
                (() => {
                  // A month before it starts says when it starts (James, 27 December 2026).
                  const first = view.wholeBasket ? null : Object.keys(plan.rows).sort().find((m) => m > month && (plan.rows[m] ?? []).some((r) => r.amount > 0.5));
                  const row = first ? orderRows(plan.rows[first])[0] : null;
                  return first && row ? (
                    <p className={styles.muted}>
                      Nothing in {monthLabel}. {plan.flow === 'savings' ? 'Saving' : 'It'} starts in {monthWord(first, true)}: {amount(row.amount)}
                      {row.due ? ` on ${row.due.getDate()} ${monthWord(first).slice(0, 3)}` : ''}
                      {walletName(row.walletId) ? ` from ${walletName(row.walletId)}` : ''}.{' '}
                      <PressButton className={styles.link} onClick={() => chooseMonth(first)}>
                        See {monthWord(first)}
                      </PressButton>
                    </p>
                  ) : (
                    <p className={styles.muted}>Nothing in this basket{view.wholeBasket ? '' : ' this month'} yet. Add an item with the plus.</p>
                  );
                })()
              )
            }
          />
          <SkippedItems items={skipped} monthLabel={monthLabel} onOpen={openItemPage} onBringBack={closed ? null : setBack} />
        </>
      )}
      {moving && (
        <MoveDatesDialog onClose={() => setMoving(false)} basket={{ id: plan.id, name: plan.name, cadence: source, income: plan.flow === 'income' }} month={month} rows={moveRows} onDone={done} />
      )}
      {back && backItem && (
        <BringBackDialog
          onClose={() => setBack(null)}
          basket={{ id: plan.id, name: plan.name, cadence: source }}
          item={backItem}
          month={month}
          usual={back.usual}
          onDone={done}
        />
      )}
      {item && (
        <BasketItemDialog
          open
          onClose={() => setItem(null)}
          basket={{ id: plan.id, name: plan.name, flow: plan.flow, fixed: plan.shape !== 'once', cadence: source }}
          item={item.draft}
          saved={item.saved}
          categories={itemCategories}
          wallets={itemWallets}
          onDone={(m) => setToast(preview ? `${m}. The preview keeps nothing.` : m)}
        />
      )}
      {editing && source && (
        <EditBasketDialog
          open
          onClose={() => setEditing(false)}
          now={now}
          plan={plan}
          source={source}
          bucket={bucket}
          items={savedItems}
          savingsCategoryId={data.categories.find((c) => c.type === 'Savings')?.id ?? null}
          names={data.plans.map((p) => p.name)}
          wallets={wallets.map((w) => ({ id: w.id, name: w.name, savings: Boolean(w.savings) }))}
          onSaved={(m) => setToast(preview ? `${m}. The preview keeps nothing.` : m)}
          onDeleted={(name, archived) => {
            handOverBasketDelete(name, preview ? null : plan.id, archived);
            router.push('/baskets');
          }}
        />
      )}
      {sharing && (
        <ShareDialog
          open
          onClose={() => setSharing(false)}
          owner={owner}
          now={now}
          what={{
            kind: 'basket',
            name: plan.name,
            flow: plan.flow,
            month: view.wholeBasket ? 'all' : month,
            months: view.wholeBasket
              ? [{ value: 'all', label: 'The whole basket', rows: view.rows }]
              : view.months.map((m) => ({ value: m.month, label: m.label, rows: orderRows(plan.rows[m.month] ?? []) })),
            walletName,
          }}
        />
      )}
      {closing && <CloseBasketDialog onClose={() => setClosing(false)} basket={{ id: plan.id, name: plan.name, planned: plan.planned[month] ?? 0, paid: plan.paid[month] ?? 0 }} month={month} onDone={done} />}
      {doneToast}
      <Toast message={toast} onClose={() => setToast(null)} />
      {filtered && (
        <div className={styles.chips}>
          <FilterChips list={list} look={look} />
          <PressButton className={styles.clear} onClick={list.clearFilters}>
            Clear
          </PressButton>
        </div>
      )}
    </div>
  );
}
