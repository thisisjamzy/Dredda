'use client';

// How a savings basket grows, and what is already set aside for it (James,
// 24 December 2026). Shared by New basket and Edit basket.

import { amount, AmountField, amountOf, GROWTH_CHOICES, monthlyToReach, Optional, SAVE_OFTEN_CHOICES, START_MODE_CHOICES, type BasketDraft } from '@/src/entities/Money';
import { ChoiceChips, DateField, Segmented, Select, TextField } from '@/src/shared/ui';
import styles from './CreateBasket.module.css';

type Wallet = { id: string; name: string; savings: boolean; balance?: number };

type Props = {
  draft: BasketDraft;
  set: (patch: Partial<BasketDraft>) => void;
  wallets: Wallet[];
  now: Date;
  /** New basket asks how much each time; Edit basket changes that on the items. */
  schedule: boolean;
  problem?: string | null;
};

/** What a share of a wallet comes to now. */
export function startNow(d: BasketDraft, wallets: Wallet[]): number | null {
  const w = wallets.find((x) => x.id === d.startWalletId);
  if (!d.startOn || !w || w.balance === undefined) return null;
  const balance = Math.max(0, w.balance);
  if (d.startMode === 'all') return balance;
  if (d.startMode === 'amount') return Math.min(amountOf(d.startValue), balance);
  return (balance * Math.min(100, amountOf(d.startValue))) / 100;
}

export function SavingsFields({ draft, set, wallets, now, schedule, problem }: Props) {
  const started = startNow(draft, wallets) ?? 0;
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const byDate = draft.byDate ? new Date(`${draft.byDate}T00:00`) : null;
  const needed = draft.growth === 'by_date' ? monthlyToReach(amountOf(draft.target), started, byDate, month) : null;
  const startWallet = wallets.find((w) => w.id === draft.startWalletId);

  return (
    <>
      <ChoiceChips label="How will you save?" value={draft.growth} options={GROWTH_CHOICES} onChange={(growth) => set({ growth })} />
      {draft.growth === 'schedule' && schedule && (
        <>
          <ChoiceChips label="How often will you put money aside?" value={draft.saveOften} options={SAVE_OFTEN_CHOICES} onChange={(saveOften) => set({ saveOften })} />
          <TextField label="How much each time?" inputMode="decimal" value={draft.each} onChange={(e) => set({ each: e.target.value })} suffix="FCFA" placeholder="0" />
        </>
      )}
      {draft.growth === 'by_date' && (
        <>
          <DateField label="By when?" value={draft.byDate} onChange={(byDate) => set({ byDate, each: '' })} />
          {needed !== null && needed > 0.5 && <p className={styles.muted}>That is about {amount(needed)} a month. Dredda works it out again each month from what you have saved.</p>}
        </>
      )}
      {draft.growth === 'whenever' && (
        <>
          <p className={styles.muted}>No monthly plan. Put money in whenever you can; every save counts.</p>
          <AmountField label="Keep at least this in the wallet (optional)" value={draft.floor} onChange={(floor) => set({ floor })} />
        </>
      )}
      {draft.growth !== 'whenever' && (
        <ChoiceChips
          label="How does the money move?"
          value={draft.saveAuto ? 'auto' : 'hand'}
          options={[
            { value: 'hand', label: 'I move it myself' },
            { value: 'auto', label: 'Taken automatically' },
          ]}
          onChange={(v) => set({ saveAuto: v === 'auto' })}
        />
      )}
      <Optional title="Some is already set aside" note="Money already in a wallet that counts towards this. Nothing moves." on={draft.startOn} onChange={(startOn) => set({ startOn })}>
        <div className={styles.startFields}>
          <Select label="Where is it?" showLabel value={draft.startWalletId ?? ''} options={[{ value: '', label: 'Choose a wallet' }, ...wallets.map((w) => ({ value: w.id, label: w.name }))]} onChange={(v) => set({ startWalletId: v || null })} />
          <Segmented label="How much of it counts?" value={draft.startMode} options={START_MODE_CHOICES} onChange={(startMode) => set({ startMode, startValue: '' })} />
          {draft.startMode === 'amount' && <AmountField label="Amount" value={draft.startValue} onChange={(startValue) => set({ startValue })} />}
          {draft.startMode === 'percent' && <TextField label="Share" inputMode="decimal" value={draft.startValue} onChange={(e) => set({ startValue: e.target.value.replace(/[^\d.]/g, '') })} suffix="%" placeholder="0" hint="It follows the wallet: as the wallet grows, so does this." />}
          {startWallet && startWallet.balance !== undefined && (
            <p className={styles.muted}>
              {startWallet.name} holds {amount(Math.max(0, startWallet.balance))}. {amount(started)} counts towards this now.
            </p>
          )}
        </div>
      </Optional>
      {problem && <p className={styles.problem}>{problem}</p>}
    </>
  );
}
