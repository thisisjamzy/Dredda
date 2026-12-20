'use client';

import { useState } from 'react';
import { amount, AmountBox, amountOfEntry, changeMonthAmount, monthWord, useWalletWriter } from '@/src/entities/Money';
import { Dialog, Segmented } from '@/src/shared/ui';
import { Actions, Sums, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Props = {
  onClose: () => void;
  item: { bucketId: string; bucketName: string; itemId: string; month: string; name: string; due: Date | null; recurring: boolean; occurrences: number; planned: number; currency: string };
  /** The basket's plan for the month, and what is not planned, before the change. */
  basketPlanned: number;
  notPlanned: number;
  /** Money in adds to what is not planned; everything else takes from it. */
  income: boolean;
  onDone: Done;
};

/** "Change December's amount": this month only, or from this month on. */
export function ChangeMonthDialog({ onClose, item, basketPlanned, notPlanned, income, onDone }: Props) {
  const word = monthWord(item.month);
  const [text, setText] = useState(String(item.planned));
  const [scope, setScope] = useState<'month' | 'future'>('month');
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const change = n - item.planned;

  const save = async () => {
    const { ok } = await run((uid, ctx) => changeMonthAmount(uid, item, n, scope, ctx));
    if (!ok) return;
    onDone(`${item.name} is ${amount(n)} ${!item.recurring || scope === 'month' ? `for ${word}` : `from ${word}`}`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={`Change ${word}'s amount`} phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {item.name}, {item.bucketName}
        </p>
        <AmountBox value={text} onChange={setText} note={`It was ${amount(item.planned)}${item.occurrences > 1 ? `, ${item.occurrences} times` : ''}`} />
        {item.recurring && (
          <Segmented
            label="Change it for"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'month', label: `${word} only` },
              { value: 'future', label: 'Every month from now' },
            ]}
          />
        )}
        <Sums
          lines={[
            [`${item.bucketName} in ${word}`, basketPlanned + change],
            ['Not planned yet', notPlanned + (income ? change : -change)],
          ]}
        />
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error} disabled={n <= 0 || change === 0}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}
