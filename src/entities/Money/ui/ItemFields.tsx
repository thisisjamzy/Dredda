'use client';

import { ChoiceChips, DateField, PressButton, RadioCards, Select, TextField } from '@/src/shared/ui';
import { CategoryField } from './CategoryField';
import type { CategoryType } from '../model/categories';
import { HOW_SPENT, ITEM_OFTEN_CHOICES, SPEND_DAYS, itemProblems, type ItemDraft, type ItemOften } from '../model/basketForm';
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
  /** How often its basket repeats ("Every month"); null for a one-time basket, whose items do not repeat. */
  basketOften?: string | null;
};

/** A basket item: the amount, what it is, its category and date, the wallet, and notes
 *  (design: Forms, "New basket item"). */
export function ItemFields({ item, onChange, categories, wallets, basketName, tried, walletLabel = 'Pay from', categoryType = 'Expense', basketOften = null }: Props) {
  const problems = itemProblems(item);
  const set = (patch: Partial<ItemDraft>) => onChange({ ...item, ...patch });
  // A one-time basket has nothing to follow: following it means one time.
  const often: ItemOften = !basketOften && item.often === 'basket' ? 'once' : (item.often ?? 'basket');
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
      {/* How often this item repeats, and until when (James, 27 December 2026). */}
      {/* Shown for every item, a one-time basket's too (issue 25): "Like the basket" only where the basket repeats. */}
      {item.often !== undefined && (
        <div className={styles.pair}>
          <Select
            label="How often"
            showLabel
            value={often}
            options={basketOften ? ITEM_OFTEN_CHOICES.map((o) => (o.value === 'basket' ? { value: o.value, label: `Like the basket (${basketOften.toLowerCase()})` } : o)) : ITEM_OFTEN_CHOICES.filter((o) => o.value !== 'basket')}
            onChange={(v) => set({ often: v as ItemOften, ...(v === 'once' ? { until: '' } : {}) })}
          />
          {often !== 'once' && <Select label="Until" showLabel value={item.until ?? ''} options={untilChoices(item.until ?? '')} onChange={(v) => set({ until: v })} />}
        </div>
      )}
      {/* How it is spent decides when it is called late, or never (issue 34). */}
      {categoryType === 'Expense' && (
        <>
          <RadioCards label="How do you spend this?" value={item.how ?? 'at_once'} options={HOW_SPENT} onChange={(how) => set({ how, spendDays: how === 'bit_by_bit' ? (item.spendDays ?? 'every') : null })} />
          {item.how === 'bit_by_bit' && (
            <>
              <ChoiceChips label="On which days?" value={Array.isArray(item.spendDays) ? 'some' : (item.spendDays ?? 'any')} options={SPEND_DAYS} onChange={(v) => set({ spendDays: v === 'some' ? [1, 3, 5] : v })} />
              {Array.isArray(item.spendDays) && (
                <div className={styles.days} role="group" aria-label="Days you spend it">
                  {WEEK.map((name, n) => {
                    const list = item.spendDays as number[];
                    const on = list.includes(n + 1);
                    return (
                      <PressButton key={name} aria-pressed={on} aria-label={name} className={`${styles.day} ${on ? styles.dayOn : ''}`} onClick={() => (on && list.length === 1 ? undefined : set({ spendDays: on ? list.filter((d) => d !== n + 1) : [...list, n + 1].sort() }))}>
                        {name.slice(0, 2)}
                      </PressButton>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}
      <Select label={walletLabel} showLabel value={item.walletId ?? ''} options={[{ value: '', label: 'Choose a wallet' }, ...wallets.map((w) => ({ value: w.id, label: w.name }))]} onChange={(v) => set({ walletId: v || null })} />
      <TextField label="Notes" value={item.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Anything to remember" autoComplete="off" />
    </div>
  );
}

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** No end, or the last month it applies, for the next two years. */
function untilChoices(current: string): { value: string; label: string }[] {
  const now = new Date();
  const months = Array.from({ length: 25 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    return { value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleString('en-GB', { month: 'long', year: 'numeric' }) };
  });
  const past = current && !months.some((m) => m.value === current) ? [{ value: current, label: new Date(`${current}-01T00:00`).toLocaleString('en-GB', { month: 'long', year: 'numeric' }) }] : [];
  return [{ value: '', label: 'No end' }, ...past, ...months];
}
