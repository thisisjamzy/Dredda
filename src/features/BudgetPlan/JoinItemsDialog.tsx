'use client';

// Join two items that are really the same payment (James, 28 December 2026).
// Pick the other item; the dialog says what moves, then every payment and
// money move on it comes here and it is deleted for good.

import { useEffect, useState } from 'react';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { joinItems, joinPreview, useWalletWriter, type JoinPreview } from '@/src/entities/Money';
import { Dialog, Select } from '@/src/shared/ui';
import { Actions, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Props = {
  onClose: () => void;
  basket: { id: string; name: string };
  keep: { id: string; name: string };
  others: { id: string; name: string }[];
  onDone: Done;
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function JoinItemsDialog({ onClose, basket, keep, others, onDone }: Props) {
  const { user } = useFirebaseUser();
  const [extra, setExtra] = useState('');
  const [preview, setPreview] = useState<JoinPreview | null>(null);
  const { run, busy, error } = useWalletWriter();
  const other = others.find((o) => o.id === extra) ?? null;

  useEffect(() => {
    if (!user || !extra) return;
    let live = true;
    joinPreview(user.uid, extra).then((p) => live && setPreview(p));
    return () => {
      live = false;
    };
  }, [user, extra]);

  const save = async () => {
    if (!other) return;
    const { ok } = await run((uid, ctx) => joinItems(uid, basket.id, keep.id, other.id, ctx));
    if (!ok) return;
    onDone(`${other.name} joined into ${keep.name}`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Join with another item" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>For two items in {basket.name} that are really the same payment. Payments on the other item come to {keep.name}, then the other item is deleted.</p>
        <Select
          label="Join which item into this one?"
          showLabel
          value={extra}
          options={[{ value: '', label: others.length ? 'Choose an item' : 'No other item in this basket' }, ...others.map((o) => ({ value: o.id, label: o.name }))]}
          onChange={(v) => {
            setPreview(null);
            setExtra(v);
          }}
        />
        {other && preview && (
          <p className={preview.blocked ? styles.problem : styles.lead}>
            {preview.blocked
              ? `Budget was moved into or out of ${other.name}. Undo those moves first, then join them.`
              : `${count(preview.payments, 'payment', 'payments')}${preview.moves ? ` and ${count(preview.moves, 'money move', 'money moves')}` : ''} move to ${keep.name}. ${keep.name} keeps its own plan, and ${other.name} is deleted for good: this cannot be undone.`}
          </p>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error} disabled={!other || !preview || preview.blocked > 0}>
          Join them
        </Actions>
      </div>
    </Dialog>
  );
}
