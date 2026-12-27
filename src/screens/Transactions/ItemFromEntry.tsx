'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, Check, Info, ShoppingBasket, Trash2, X } from 'lucide-react';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import {
  amount,
  amountOf,
  entryRowClass,
  EntryRow,
  filledFrom,
  fromEntryState,
  itemAddedMessage,
  itemInputOf,
  itemOfEntry,
  itemProblems,
  linkEntryToItem,
  longDayOf,
  readEntry,
  sampleStoredEntry,
  saveBasketItem,
  shortDay,
  useBaskets,
  useEntryOptions,
  useLedgerEntry,
  useWalletWriter,
  whatHappens,
  type ItemDraft,
  type LedgerNames,
  type StoredEntry,
} from '@/src/entities/Money';
import { AnchoredMenu, Button, ButtonLink, IconButton, PressButton, RangeCalendar, SidePanel } from '@/src/shared/ui';
import styles from './ItemFromEntry.module.css';

export type ItemAdded = { message: string; entryId: string; link: { bucketId: string; itemId: string } | null };

type Props = {
  entryId: string;
  preview: boolean;
  names: LedgerNames;
  onClose: () => void;
  /** Saved: back to Transactions with the message and its Undo. */
  onAdded: (added: ItemAdded) => void;
};

const dayToDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const toDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** One field of the item: a label and its value, tapped to change it in place. */
function Cell({ label, value, open, onToggle, children, wide }: { label: string; value: string; open: boolean; onToggle: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`${styles.cellWrap} ${wide ? styles.cellWide : ''}`}>
      <PressButton className={styles.cell} aria-haspopup="dialog" aria-expanded={open} onClick={onToggle}>
        <span className={styles.cellLabel}>{label}</span>
        <span className={styles.cellValue}>{value}</span>
        <ArrowUpRight size={16} aria-hidden className={styles.cellArrow} />
      </PressButton>
      <AnchoredMenu open={open} onClose={onToggle} label={label} role="dialog" className={styles.cellMenu}>
        {children}
      </AnchoredMenu>
    </div>
  );
}

/** A short list to pick one from, as in the cells' menus. */
function PickList({ options, value, onPick }: { options: { id: string; name: string }[]; value: string | null; onPick: (id: string) => void }) {
  return (
    <ul className={styles.pickList}>
      {options.map((o) => (
        <li key={o.id}>
          <button type="button" className={`${styles.pickRow} ${o.id === value ? styles.pickOn : ''}`} onClick={() => onPick(o.id)}>
            {o.name}
            {o.id === value && <Check size={16} aria-hidden />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A dead end (as designed): an icon, what happened, and the way on. */
function DeadEnd({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className={styles.deadEnd}>
      <span className={styles.deadIcon}>{icon}</span>
      <h3 className={styles.deadTitle}>{title}</h3>
      <p className={styles.muted}>{text}</p>
      <div className={styles.deadActions}>{children}</div>
    </div>
  );
}

/**
 * New basket item from an entry (build brief C2): a side window over
 * Transactions (the whole screen on phones). Choose the basket, check the item
 * filled in from the entry, and add both in one step: the item with Dreda's
 * createBucketLineItem, then the entry into it with assignTransactionToItem.
 */
export function ItemFromEntry({ entryId, preview, names, onClose, onAdded }: Props) {
  const { user } = useFirebaseUser();
  const uid = user?.uid ?? null;
  const { plans, wallets, categories, now, loading, itemSources } = useBaskets();
  const { entry: ledgerEntry } = useLedgerEntry(entryId, names);
  const [read, setRead] = useState<StoredEntry | 'gone' | null>(() => (preview ? (sampleStoredEntry(entryId) ?? 'gone') : null));
  const [basketId, setBasketId] = useState<string | null>(null);
  const [step, setStep] = useState<'basket' | 'item'>('basket');
  const [item, setItem] = useState<ItemDraft | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();

  useEffect(() => {
    if (preview || !uid) return;
    let live = true;
    readEntry(uid, entryId, 'transaction').then(
      (e) => live && setRead(e ?? 'gone'),
      () => live && setRead('gone'),
    );
    return () => {
      live = false;
    };
  }, [preview, uid, entryId]);

  const entry = typeof read === 'object' && read ? read : null;
  const { look } = useEntryOptions(entry ? toDay(entry.date) : toDay(now));
  const state = loading ? ({ kind: 'loading' } as const) : fromEntryState(read, plans, now);
  const basket = plans.find((p) => p.id === basketId) ?? null;
  const income = entry?.direction === 'Inflow';
  // The entry's category by its id; the sample's ids differ, so by its name there.
  const categoryName = categories.find((c) => c.id === entry?.categoryId)?.name ?? (ledgerEntry?.row.category || undefined);
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));

  const card = ledgerEntry && state.kind !== 'gone' && (
    <div className={`${styles.entryCard} ${entryRowClass}`}>
      <EntryRow row={ledgerEntry.row} time="" wallet={`${ledgerEntry.row.wallet}, ${shortDay(ledgerEntry.row.date)}`} />
    </div>
  );

  const goOn = () => {
    if (!entry || !basketId) return;
    setItem((i) => {
      if (i) return i;
      const filled = itemOfEntry(entry, categoryName);
      const byName = categories.find((c) => c.name === categoryName);
      return categories.some((c) => c.id === filled.categoryId) || !byName ? filled : { ...filled, categoryId: byName.id };
    });
    setStep('item');
  };

  const save = async () => {
    if (!entry || !basket || !item) return;
    const p = itemProblems(item);
    if (p.name || p.amount) {
      setTried(true);
      return;
    }
    const kind = income ? 'income' : 'expense';
    const input = itemInputOf(item, { kind, startMonth: '', neededBy: '' });
    if (income) input.toAccountId = item.walletId;
    let link: ItemAdded['link'] = null;
    const { ok } = await run(async (u, ctx) => {
      const itemId = await saveBasketItem(u, basket.id, basket.shape === 'once' || basket.shape === 'month_by_month' ? 'Variable' : 'Fixed', null, input);
      link = { bucketId: basket.id, itemId };
      await linkEntryToItem(u, entry.id, link, ctx);
    });
    if (ok) onAdded({ message: itemAddedMessage(item, basket.name), entryId: entry.id, link });
  };

  // Already planned in this basket: link the entry to that item, not a new one (James, 27 December 2026).
  const linkTo = async (target: { id: string; name: string }) => {
    if (!entry || !basket) return;
    const link = { bucketId: basket.id, itemId: target.id };
    const { ok } = await run((u, ctx) => linkEntryToItem(u, entry.id, link, ctx));
    if (ok) onAdded({ message: `Linked to ${target.name} in ${basket.name}`, entryId: entry.id, link });
  };
  const already = basket ? (itemSources[basket.id] ?? []).filter((i) => !(i as { archived?: boolean }).archived) : [];

  let body: ReactNode;
  let foot: ReactNode = null;
  if (state.kind === 'loading') {
    body = <p className={styles.muted}>Loading the entry.</p>;
  } else if (state.kind === 'gone') {
    body = (
      <DeadEnd icon={<Trash2 size={20} aria-hidden />} title="This entry was deleted" text="There is nothing to turn into an item. It may have been deleted on another device.">
        <Button onClick={onClose}>Back to transactions</Button>
      </DeadEnd>
    );
  } else if (state.kind === 'inBasket') {
    body = (
      <>
        {card}
        <DeadEnd icon={<ShoppingBasket size={20} aria-hidden />} title={`${ledgerEntry?.row.title ?? (entry ? filledFrom(entry, categoryName) : 'This entry')} is already in ${state.basket}`} text="Move it from the entry, with Change basket, if it belongs somewhere else.">
          <ButtonLink href={`/edit/${encodeURIComponent(entryId)}`}>Open the entry</ButtonLink>
        </DeadEnd>
      </>
    );
  } else if (state.kind === 'noBasket') {
    const word = state.flow === 'income' ? 'income' : 'spending';
    body = (
      <>
        {card}
        <DeadEnd icon={<Info size={20} aria-hidden />} title={`No ${word} basket yet`} text={`Make a ${word} basket first, then come back to add this item.`}>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <ButtonLink href="/baskets?new=1">New basket</ButtonLink>
        </DeadEnd>
      </>
    );
  } else if (step === 'basket' || !item || !basket || !entry) {
    body = (
      <>
        {card}
        <div className={styles.section}>
          <p className={styles.sectionHead}>
            Which basket?
            <span className={styles.muted}>{state.flow === 'income' ? 'Income baskets only, because this is income.' : 'Spending baskets only, because this is an expense.'}</span>
          </p>
          <ul className={styles.baskets} role="radiogroup" aria-label="Which basket?">
            {state.choices.map((c) => {
              const on = c.id === basketId;
              return (
                <li key={c.id}>
                  <button type="button" role="radio" aria-checked={on} className={`${styles.basket} ${on ? styles.basketOn : ''}`} onClick={() => setBasketId(c.id)}>
                    <span className={styles.basketIcon}>
                      <ShoppingBasket size={18} aria-hidden />
                    </span>
                    <span className={styles.basketText}>
                      <span>{c.name}</span>
                      <span className={styles.basketLine}>{c.line}</span>
                    </span>
                    <span className={`${styles.radio} ${on ? styles.radioOn : ''}`} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </>
    );
    foot = (
      <div className={styles.actions}>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={goOn} disabled={!basketId || !entry}>
          Continue
        </Button>
      </div>
    );
  } else {
    const set = (patch: Partial<ItemDraft>) => setItem({ ...item, ...patch });
    const problems = itemProblems(item);
    const choices = state.choices;
    const kindCategories = categories.filter((c) => c.type === (income ? 'Income' : 'Expense'));
    const kindWallets = wallets.filter((w) => (income ? true : !w.savings));
    const once = basket.shape === 'once' || basket.shape === 'month_by_month';
    const when = item.due ? `${longDayOf(item.due)}${once ? ', just once' : ', then every month'}` : 'No date';
    body = (
      <>
        {already.length > 0 && (
          <div className={styles.linkBox}>
            <p className={styles.cellLabel}>Already planned in {basket.name}? Link it to that item instead</p>
            <ul className={styles.linkList}>
              {already.map((i) => (
                <li key={i.id}>
                  <PressButton className={styles.linkItem} disabled={busy} onClick={() => linkTo(i)}>
                    <span>{i.name}</span>
                    <span className={styles.muted}>{amount(i.amount)}</span>
                  </PressButton>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className={styles.filled}>
          <Info size={18} aria-hidden />
          {already.length > 0 ? 'Or add it as a new item. ' : ''}Filled in from {ledgerEntry?.row.title ?? filledFrom(entry, categoryName)}. Change anything before you add it.
        </p>
        <div className={styles.cells}>
          <label className={`${styles.cell} ${styles.cellInput} ${tried && problems.name ? styles.cellProblem : ''}`}>
            <span className={styles.cellLabel}>Item name</span>
            <input className={styles.cellField} value={item.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" aria-invalid={tried && Boolean(problems.name)} />
          </label>
          <Cell label="Basket" value={basket.name} open={open === 'basket'} onToggle={() => toggle('basket')}>
            <PickList
              options={choices}
              value={basket.id}
              onPick={(id) => {
                setBasketId(id);
                setOpen(null);
              }}
            />
          </Cell>
          <label className={`${styles.cell} ${styles.cellInput} ${tried && problems.amount ? styles.cellProblem : ''}`}>
            <span className={styles.cellLabel}>Amount</span>
            <span className={styles.cellAmount}>
              <input className={styles.cellField} inputMode="numeric" autoComplete="off" value={item.amount ? amount(amountOf(item.amount)) : ''} onChange={(e) => set({ amount: e.target.value.replace(/\D/g, '') })} aria-invalid={tried && Boolean(problems.amount)} />
              FCFA
            </span>
          </label>
          <Cell label="Category" value={kindCategories.find((c) => c.id === item.categoryId)?.name ?? categoryName ?? 'Choose'} open={open === 'category'} onToggle={() => toggle('category')}>
            <PickList
              options={kindCategories}
              value={item.categoryId}
              onPick={(id) => {
                set({ categoryId: id });
                setOpen(null);
              }}
            />
          </Cell>
          <Cell label="Wallet" value={kindWallets.find((w) => w.id === item.walletId)?.name ?? 'Choose'} open={open === 'wallet'} onToggle={() => toggle('wallet')}>
            <PickList
              options={kindWallets}
              value={item.walletId}
              onPick={(id) => {
                set({ walletId: id });
                setOpen(null);
              }}
            />
          </Cell>
          <Cell label="When" value={when} open={open === 'when'} onToggle={() => toggle('when')}>
            <RangeCalendar
              single
              from={item.due ? dayToDate(item.due) : null}
              to={item.due ? dayToDate(item.due) : null}
              onPick={(d) => {
                set({ due: toDay(d) });
                setOpen(null);
              }}
            />
          </Cell>
        </div>
        {tried && (problems.name || problems.amount) && (
          <p className={styles.problem} role="alert">
            {problems.name ?? problems.amount}
          </p>
        )}
        <div className={styles.section}>
          <p className={styles.sectionHead}>What happens</p>
          <ul className={styles.happens}>
            {whatHappens(basket.name, item, entry, look.unplanned?.total ?? null).map((line) => (
              <li key={line}>
                <Check size={16} aria-hidden className={styles.red} />
                {line}
              </li>
            ))}
          </ul>
        </div>
        {error && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
      </>
    );
    foot = (
      <div className={styles.actions}>
        <PressButton className={styles.backIcon} aria-label="Back" onClick={() => setStep('basket')}>
          <ArrowLeft size={20} aria-hidden />
        </PressButton>
        <Button variant="outline" className={styles.backWide} onClick={() => setStep('basket')}>
          Back
        </Button>
        <Button onClick={save} loading={busy}>
          Add item and the entry
        </Button>
      </div>
    );
  }

  return (
    <SidePanel open onClose={onClose} title="New basket item" header={false} ivory>
      <div className={styles.window}>
        <header className={styles.head}>
          <div>
            <h2 className={styles.title}>New basket item</h2>
            <p className={styles.sub}>From an entry that is not in a basket</p>
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} className={styles.close} />
        </header>
        <div className={styles.body}>{body}</div>
        {foot && <div className={styles.foot}>{foot}</div>}
      </div>
    </SidePanel>
  );
}
