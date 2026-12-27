'use client';

import { DateField, Select, TextField } from '@/src/shared/ui';
import { CategoryField } from './CategoryField';
import type { CategoryType } from '../model/categories';
import { itemProblems, type ItemDraft } from '../model/basketForm';
import styles from './ItemFields.module.css';

type Choice = { id: string; name: string };

type Props = {
  item: ItemDraft;
  onChange: (next: ItemDraft) => void;
  categories: Choice[];
  wallets: Choice[];
  /** Shown under the amount: "For Holiday trip". */
  basketName: string;
  /** Show problems once Add (or Save) has been pressed. */
  tried: boolean;
  /** Income: "Goes into"; savings and spending: "Pay from". */
  walletLabel?: string;
  /** The money type its categories are: spending unless said. */
  categoryType?: CategoryType;
};

/** A basket item: the amount, what it is, its category and date, the wallet, and notes
 *  (design: Forms, "New basket item"). */
export function ItemFields({ item, onChange, categories, wallets, basketName, tried, walletLabel = 'Pay from', categoryType = 'Expense' }: Props) {
  const problems = itemProblems(item);
  const set = (patch: Partial<ItemDraft>) => onChange({ ...item, ...patch });
  return (
    <div className={styles.fields}>
      <label className={styles.amountBox}>
        <span className={styles.caption}>Amount</span>
        <span className={styles.amountRow}>
          <input className={styles.amount} inputMode="decimal" autoComplete="off" placeholder="0" value={item.amount} onChange={(e) => set({ amount: e.target.value.replace(/[^\d\s.,]/g, '') })} aria-invalid={tried && Boolean(problems.amount)} />
          <span className={styles.caption}>FCFA</span>
        </span>
        <span className={styles.caption}>For {basketName}</span>
      </label>
      {tried && problems.amount && <p className={styles.problem}>{problems.amount}</p>}
      <TextField label="What is it?" value={item.name} onChange={(e) => set({ name: e.target.value })} error={tried ? problems.name : null} autoComplete="off" />
      <div className={styles.pair}>
        <CategoryField value={item.categoryId} onChange={(categoryId) => set({ categoryId })} categories={categories} type={categoryType} />
        <DateField label={categoryType === 'Income' ? 'Expected on' : 'Due'} value={item.due} onChange={(due) => set({ due })} clearable placeholder="No date" align="end" />
      </div>
      <Select label={walletLabel} showLabel value={item.walletId ?? ''} options={[{ value: '', label: 'Choose a wallet' }, ...wallets.map((w) => ({ value: w.id, label: w.name }))]} onChange={(v) => set({ walletId: v || null })} />
      <TextField label="Notes" value={item.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Anything to remember" autoComplete="off" />
    </div>
  );
}
