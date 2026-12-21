'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { itemInputOf, itemProblems, ItemFields, keptOfItem, removeBasketItem, saveBasketItem, useWalletWriter, type BasketFlow, type ItemDraft } from '@/src/entities/Money';
import { Button, Dialog, PressButton } from '@/src/shared/ui';
import styles from './BasketItem.module.css';

type Choice = { id: string; name: string };

type Props = {
  open: boolean;
  onClose: () => void;
  basket: { id: string; name: string; flow: BasketFlow; fixed: boolean };
  /** The item to change, or a new one. */
  item: ItemDraft;
  /** The saved item's fields the form does not show (kept on Save). */
  saved: Parameters<typeof keptOfItem>[0] | null;
  categories: Choice[];
  wallets: Choice[];
  onDone: (message: string) => void;
};

/** New basket item and Edit basket item (design: Forms, section 8). */
export function BasketItemDialog({ open, onClose, basket, item: start, saved, categories, wallets, onDone }: Props) {
  const [item, setItem] = useState(start);
  const [tried, setTried] = useState(false);
  const { run, busy, error, clearError } = useWalletWriter();
  const editing = Boolean(start.id);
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
    const { ok } = await run((uid) => saveBasketItem(uid, basket.id, basket.fixed ? 'Fixed' : 'Variable', start.id, input));
    if (ok) {
      onDone(editing ? `${item.name.trim()} saved` : `${item.name.trim()} added to ${basket.name}`);
      close();
    }
  };

  const remove = async () => {
    if (!start.id) return;
    const { ok } = await run((uid) => removeBasketItem(uid, basket.id, start.id!));
    if (ok) {
      onDone(`${start.name} deleted`);
      close();
    }
  };

  return (
    <Dialog open={open} onClose={close} title={editing ? 'Edit basket item' : 'New basket item'} phone="page">
      <div className={styles.body}>
        <ItemFields item={item} onChange={setItem} categories={categories} wallets={wallets} basketName={basket.name} tried={tried} walletLabel={kind === 'income' ? 'Goes into' : 'Pay from'} categoryType={kind === 'income' ? 'Income' : kind === 'savings' ? 'Savings' : 'Expense'} />
        {error && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        {editing && (
          <PressButton className={styles.delete} onClick={remove} disabled={busy}>
            <Trash2 size={16} aria-hidden />
            Delete this item
          </PressButton>
        )}
        <Button onClick={save} loading={busy}>
          {editing ? 'Save changes' : 'Add item'}
        </Button>
      </div>
    </Dialog>
  );
}
