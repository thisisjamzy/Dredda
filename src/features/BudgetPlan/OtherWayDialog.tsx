'use client';

import { useState } from 'react';
import { amount, monthWord, settleMove, unsettleMove, useWalletWriter, type MovePair } from '@/src/entities/Money';
import { Dialog, RadioCards } from '@/src/shared/ui';
import { Actions, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type What = 'wallet' | 'someone' | 'not_needed';

/** "Paid another way": the move no longer has to happen. No money is recorded. */
export function OtherWayDialog({ onClose, pair, month, onDone }: { onClose: () => void; pair: MovePair; month: string; onDone: Done }) {
  const [what, setWhat] = useState<What>('wallet');
  const { run, busy, error } = useWalletWriter();
  const savings = pair.kind === 'savings';
  const save = async () => {
    const { ok, value } = await run((uid) => settleMove(uid, { fromId: pair.fromId, toId: pair.toId, month, amount: pair.left, how: what === 'wallet' ? 'other_wallet' : 'not_needed' }));
    if (!ok) return;
    onDone(`${pair.fromName} to ${pair.toName} marked as done`, value ? (uid) => unsettleMove(uid, [value]) : undefined);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title="Paid another way" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {pair.fromName} to {pair.toName}, {amount(pair.left)}
        </p>
        <RadioCards
          label="What happened?"
          value={what}
          onChange={setWhat}
          options={[
            { value: 'wallet', title: savings ? 'Saved from another wallet' : 'Paid from another wallet', note: savings ? 'The money came from somewhere else' : 'The bills were paid without moving money' },
            { value: 'someone', title: 'Someone else paid', note: 'Nothing leaves your wallets' },
            { value: 'not_needed', title: 'No longer needed', note: savings ? 'You are not saving it this month' : 'The bills were cancelled or moved' },
          ]}
        />
        <p className={styles.hint}>
          {pair.fromName} to {pair.toName} is then marked as done for {monthWord(month)}.
        </p>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error}>
          Mark as done
        </Actions>
      </div>
    </Dialog>
  );
}
