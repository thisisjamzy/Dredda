'use client';

import { useState } from 'react';
import { addMonths } from '@/src/core/shared/budget/monthBudget';
import { addOneTime, AmountBox, dateOfDay, dayKeyOf, emptyItem, itemInputOf, itemProblems, monthKeyOfDate, monthWord, useWalletWriter } from '@/src/entities/Money';
import { Button, DateField, Dialog, Select, TextField } from '@/src/shared/ui';
import type { Done } from './parts';
import styles from './BudgetPlan.module.css';

type Choice = { id: string; name: string };
type Props = {
  onClose: () => void;
  month: string;
  now: Date;
  /** The One-time basket, or null when there is none yet. */
  basket: { id: string; kind?: 'Fixed' | 'Variable' } | null;
  categories: Choice[];
  wallets: Choice[];
  onDone: Done;
  /** Added from the Payments calendar: something to pay on its day, so it shows there. */
  payment?: boolean;
};

/** Something for this month only, kept in the One-time basket. */
export function OneTimeDialog({ onClose, month, now, basket, categories, wallets, onDone, payment = false }: Props) {
  const word = monthWord(month);
  const [item, setItem] = useState(() => ({ ...emptyItem(wallets[0]?.id ?? null), due: month === monthKeyOfDate(now) ? dayKeyOf(now) : `${month}-01` }));
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const problems = itemProblems(item);
  const due = dateOfDay(item.due);
  const wrongMonth = !due || monthKeyOfDate(due) !== month;
  const set = (patch: Partial<typeof item>) => setItem((i) => ({ ...i, ...patch }));

  const save = async () => {
    if (problems.name || problems.amount || wrongMonth) return setTried(true);
    const { ok } = await run((uid, ctx) => addOneTime(uid, basket, { ...itemInputOf(item, { kind: 'expense', startMonth: '', neededBy: '' }), ...(payment ? { itemKind: 'payment' as const } : {}) }, month, ctx));
    if (!ok) return;
    onDone(`${item.name.trim()} added for ${word}`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="One-time expense" phone="page">
      <div className={styles.body}>
        <AmountBox value={item.amount} onChange={(v) => set({ amount: v })} note={`Only for ${word}`} problem={tried ? problems.amount : null} />
        <TextField label="What is it?" value={item.name} onChange={(e) => set({ name: e.target.value })} error={tried ? problems.name : null} autoComplete="off" />
        <div className={styles.pair}>
          <Select label="Category" showLabel value={item.categoryId ?? ''} options={[{ value: '', label: 'No category' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} onChange={(v) => set({ categoryId: v || null })} />
          <DateField label="Due" value={item.due} onChange={(d) => set({ due: d })} align="end" />
        </div>
        {tried && wrongMonth && (
          <p className={styles.problem} role="alert">
            Choose a day in {word}.
          </p>
        )}
        <Select label="Pay from" showLabel value={item.walletId ?? ''} options={[{ value: '', label: 'Choose a wallet' }, ...wallets.map((w) => ({ value: w.id, label: w.name }))]} onChange={(v) => set({ walletId: v || null })} />
        <TextField label="Notes" value={item.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Anything to remember" autoComplete="off" />
        <p className={styles.hint}>
          It goes into the One-time basket for {word}. {monthWord(addMonths(month, 1))} starts with an empty one.
        </p>
        {error && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        <Button onClick={save} loading={busy}>
          Add expense
        </Button>
      </div>
    </Dialog>
  );
}
