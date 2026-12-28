'use client';

// Edit income for income kept outside baskets (issue 25, James, 27 December
// 2026): name, amount, one time or every month, the day and the wallet.

import { useEffect, useState } from 'react';
import { getIncomeLine } from '@/src/core/shared/firestore/incomeLines';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { Actions, AmountBox, amountOfEntry, editIncomeLine, useWalletWriter, type Done } from '@/src/entities/Money';
import { DateField, Dialog, Select, TextField } from '@/src/shared/ui';
import styles from './EditIncomeLine.module.css';

const pad = (n: number) => String(n).padStart(2, '0');
const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromDay = (s: string) => (s ? new Date(`${s}T00:00`) : null);

type Draft = { name: string; amount: string; often: 'once' | 'month'; day: string; walletId: string; trickle: 'day' | 'week' | null };

export function EditIncomeLineDialog({ id, wallets, onClose, onDone }: { id: string; wallets: { id: string; name: string }[]; onClose: () => void; onDone: Done }) {
  const { user } = useFirebaseUser();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [missing, setMissing] = useState(false);
  const { run, busy, error } = useWalletWriter();

  useEffect(() => {
    if (!user) return;
    let live = true;
    getIncomeLine(user.uid, id).then((l) => {
      if (!live) return;
      if (!l) return setMissing(true);
      const trickle = l.mode === 'trickle' ? (l.trickleEvery ?? 'day') : null;
      setDraft({ name: l.name, amount: String(Math.round((trickle ? l.trickleAmount : l.amount) ?? 0)), often: (l.cadence ?? '').toLowerCase() === 'once' ? 'once' : 'month', day: l.expectedOn ? toDay(l.expectedOn) : '', walletId: l.walletId ?? '', trickle });
    });
    return () => {
      live = false;
    };
  }, [user, id]);

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const n = draft ? amountOfEntry(draft.amount) : 0;
  const problem = !draft ? null : !draft.name.trim() ? 'Give it a name.' : n <= 0 ? 'Type an amount.' : draft.often === 'once' && !draft.day ? 'Choose the day it comes in.' : !draft.walletId ? 'Choose the wallet it goes into.' : null;

  const save = async () => {
    if (!draft || problem) return;
    const { ok } = await run((uid) => editIncomeLine(uid, id, { name: draft.name.trim(), amount: n, often: draft.often, expectedOn: fromDay(draft.day), walletId: draft.walletId }));
    if (!ok) return;
    onDone(`${draft.name.trim()} saved`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Edit income" phone="page">
      <div className={styles.body}>
        {missing && <p className={styles.problem}>This income was not found.</p>}
        {draft && (
          <>
            <AmountBox label={draft.trickle ? `Amount each ${draft.trickle}` : 'Amount'} value={draft.amount} onChange={(amount) => set({ amount })} />
            <TextField label="What is it?" value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
            {!draft.trickle && (
              <div className={styles.pair}>
                <Select
                  label="How often"
                  showLabel
                  value={draft.often}
                  options={[
                    { value: 'once', label: 'One time' },
                    { value: 'month', label: 'Every month' },
                  ]}
                  onChange={(v) => set({ often: v as Draft['often'] })}
                />
                <DateField label="Expected on" value={draft.day} onChange={(day) => set({ day })} clearable={draft.often === 'month'} placeholder="No date" align="end" />
              </div>
            )}
            <Select label="Goes into" showLabel value={draft.walletId} options={[{ value: '', label: 'Choose a wallet' }, ...wallets.map((w) => ({ value: w.id, label: w.name }))]} onChange={(walletId) => set({ walletId })} />
            {problem && <p className={styles.problem}>{problem}</p>}
          </>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error} disabled={!draft || Boolean(problem)}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}
