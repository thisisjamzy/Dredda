'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { itemInputOf, itemProblems, ItemFields, keptOfItem, moveItemDates, recurrenceOf, deleteItem, saveBasketItem, setItemUntil, toDate, useWalletWriter, type BasketFlow, type BasketItemSource, type ItemDraft } from '@/src/entities/Money';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import type { BasketCadence } from '@/src/core/shared/firestore/types';

const OFTEN_WORD: Partial<Record<BasketCadence, string>> = { Daily: 'Every day', Weekly: 'Every week', Monthly: 'Every month', Quarterly: 'Every 3 months', Yearly: 'Every year', Custom: 'Its own schedule' };
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { Button, Dialog, PressButton } from '@/src/shared/ui';
import styles from './BasketItem.module.css';

type Choice = { id: string; name: string };

type Props = {
  open: boolean;
  onClose: () => void;
  basket: { id: string; name: string; flow: BasketFlow; fixed: boolean; cadence?: CadenceBasket | null };
  /** The item to change, or a new one. */
  item: ItemDraft;
  /** The saved item's fields the form does not show (kept on Save). */
  saved: Parameters<typeof keptOfItem>[0] | null;
  categories: Choice[];
  wallets: Choice[];
  onDone: (message: string) => void;
  /** Runs once a new item is saved, in the same step: such as putting an entry in it. */
  afterSave?: (uid: string, itemId: string, ctx: CurrencyContext) => Promise<void>;
  /** What the Add button says. */
  addLabel?: string;
};

/** New basket item and Edit basket item (design: Forms, section 8). */
export function BasketItemDialog({ open, onClose, basket, item: start, saved, categories, wallets, onDone, afterSave, addLabel = 'Add item' }: Props) {
  const [item, setItem] = useState(start);
  const [tried, setTried] = useState(false);
  const { run, busy, error, clearError } = useWalletWriter();
  const editing = Boolean(start.id);
  // A one-time basket's items do not repeat; otherwise each item can follow it or have its own.
  // The cadence items really follow: only one stored on the basket (itemSchedule), so the form
  // never says "Like the basket (every month)" for a basket whose items each come once.
  const cadence = basket.cadence?.cadence ?? 'Once';
  const basketOften = cadence === 'Once' ? null : (OFTEN_WORD[cadence] ?? null);
  const kind = basket.flow === 'income' ? 'income' : basket.flow === 'savings' ? 'savings' : 'expense';

  const close = () => {
    clearError();
    onClose();
  };

  const save = async () => {
    const p = itemProblems(item);
    if (p.name || p.amount) {
      setTried(true);
      return;
    }
    const input = { ...itemInputOf(item, { kind, startMonth: '', neededBy: '' }), ...(saved ? keptOfItem(saved) : {}) };
    if (kind === 'income' && !saved) input.toAccountId = item.walletId;
    // The form's own choice wins over the saved schedule (James, 27 December 2026).
    if (item.often !== undefined) input.recurrence = recurrenceOf(item.often);
    const until = item.often === 'once' ? '' : (item.until ?? '');
    const untilChanged = until !== (start.until ?? '');
    const { ok } = await run(async (uid, ctx) => {
      const id = await saveBasketItem(uid, basket.id, basket.fixed ? 'Fixed' : 'Variable', start.id, input);
      // A new date moves every month from now on, months with their own date
      // included (James, 27 December 2026): before, only the usual date changed.
      if (saved && start.id && item.due && item.due !== start.due) {
        const at = toDate(item.due);
        const now = new Date();
        const later = at > now ? at : now;
        const month = `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}`;
        await moveItemDates(uid, basket.id, [saved as BasketItemSource], month, at.getDate(), 'future', basket.cadence ?? null);
      }
      if (untilChanged) await setItemUntil(uid, basket.id, id, until || null);
      if (afterSave) await afterSave(uid, id, ctx);
    });
    if (ok) {
      onDone(editing ? `${item.name.trim()} saved` : `${item.name.trim()} added to ${basket.name}`);
      close();
    }
  };

  const remove = async () => {
    if (!start.id) return;
    // Delete always works (James, 28 December 2026): for good when nothing was recorded, else hidden everywhere.
    const { ok, value } = await run((uid) => deleteItem(uid, basket.id, start.id!));
    if (ok) {
      onDone(value === 'hidden' ? `${start.name} deleted. What was paid stays, as not planned` : `${start.name} deleted`);
      close();
    }
  };

  return (
    <Dialog open={open} onClose={close} title={editing ? 'Edit basket item' : 'New basket item'} phone="page">
      <div className={styles.body}>
        <ItemFields item={item} onChange={setItem} categories={categories} wallets={wallets} basketName={basket.name} tried={tried} walletLabel={kind === 'income' ? 'Goes into' : 'Pay from'} categoryType={kind === 'income' ? 'Income' : kind === 'savings' ? 'Savings' : 'Expense'} basketOften={basketOften} />
        {error && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        <div className={styles.footer}>
          {editing && (
            <PressButton className={styles.delete} onClick={remove} disabled={busy}>
              <Trash2 size={16} aria-hidden />
              Delete this item
            </PressButton>
          )}
          <Button onClick={save} loading={busy}>
            {editing ? 'Save changes' : addLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
