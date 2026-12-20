'use client';

import { useState } from 'react';
import { BarChart3, Check, CircleAlert } from 'lucide-react';
import { amount, closeBasketMonth, monthWord, reopenBasketMonth, useWalletWriter } from '@/src/entities/Money';
import { Dialog, RadioCards, TextField } from '@/src/shared/ui';
import { Actions, Sums, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Props = {
  onClose: () => void;
  basket: { id: string; name: string; planned: number; paid: number };
  month: string;
  onDone: Done;
};

type Went = 'plan' | 'little' | 'hard';
const OPTIONS = [
  { value: 'plan' as const, title: 'Went to plan', note: 'Everything paid on time', icon: Check },
  { value: 'little' as const, title: 'A little over or under', note: 'Small changes, nothing to fix', icon: BarChart3 },
  { value: 'hard' as const, title: 'A hard month', note: 'Something went wrong', icon: CircleAlert },
];

/** "Close for November": the basket is finished with for the month, with how it went. */
export function CloseBasketDialog({ onClose, basket, month, onDone }: Props) {
  const word = monthWord(month);
  const left = basket.planned - basket.paid;
  const [went, setWent] = useState<Went>(Math.abs(left) < 1 ? 'plan' : 'little');
  const [note, setNote] = useState('');
  const { run, busy, error } = useWalletWriter();

  const save = async () => {
    // Dreda keeps one note per closed month: how it went, then what was typed.
    const text = [OPTIONS.find((o) => o.value === went)!.title, note.trim()].filter(Boolean).join('. ');
    const { ok } = await run((uid) => closeBasketMonth(uid, basket.id, month, text));
    if (!ok) return;
    onDone(`${basket.name} closed for ${word}`, (uid) => reopenBasketMonth(uid, basket.id, month));
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={`Close for ${word}`} phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          Nothing more can be added to {basket.name} for {word}. You can open it again from its menu.
        </p>
        <div>
          <p className={styles.label}>
            {basket.name}, {word}
          </p>
          <Sums
            lines={[
              ['Planned', basket.planned],
              ['Paid', basket.paid],
              [left >= 0 ? 'Left over' : 'Over plan', Math.abs(left)],
            ]}
          />
        </div>
        <RadioCards label="How did it go?" value={went} options={OPTIONS} onChange={setWent} />
        <TextField label="Notes" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" autoComplete="off" />
        {left > 0.5 && (
          <p className={styles.hint}>
            The {amount(left)} left stays in {basket.name} for {word} unless you move it.
          </p>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error}>
          Close basket
        </Actions>
      </div>
    </Dialog>
  );
}
