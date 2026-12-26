'use client';

// A skipped item back in its month (James, 26 December 2026): with its usual
// amount, or a different one for that month only. Undo skips it again.

import { useState } from 'react';
import { amount, AmountBox, amountOfEntry, bringBack, monthWord, useWalletWriter, type BasketItemSource } from '@/src/entities/Money';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import { Dialog } from '@/src/shared/ui';
import { Actions, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Props = {
  onClose: () => void;
  basket: { id: string; name: string; cadence: CadenceBasket | null };
  item: BasketItemSource;
  month: string;
  /** What it would plan that month if it were not skipped. */
  usual: number;
  onDone: Done;
};

export function BringBackDialog({ onClose, basket, item, month, usual, onDone }: Props) {
  const word = monthWord(month);
  const [text, setText] = useState(String(usual));
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const same = Math.abs(n - usual) < 0.5;

  const save = async () => {
    const { ok, value } = await run((uid) => bringBack(uid, basket.id, item, month, same ? null : n, basket.cadence));
    if (!ok) return;
    onDone(`${item.name} is back in ${word}${same ? '' : `, ${amount(n)}`}`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={`Bring back in ${word}`} phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {item.name}, {basket.name}. It was skipped in {word}.
        </p>
        <AmountBox label={`Amount for ${word}`} value={text} onChange={setText} note={same ? 'Its usual amount' : `Usually ${amount(usual)}. Other months stay as they are.`} />
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error} disabled={n <= 0}>
          Bring it back
        </Actions>
      </div>
    </Dialog>
  );
}
