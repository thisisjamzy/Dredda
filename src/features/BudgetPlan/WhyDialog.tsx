'use client';

import { useId, useState } from 'react';
import { amount, explainOverspend, monthWord, useWalletWriter, type OverspendNote } from '@/src/entities/Money';
import { Dialog, Segmented } from '@/src/shared/ui';
import { Actions, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Props = {
  onClose: () => void;
  item: { bucketId: string; itemId: string; month: string; name: string; over: number; toCover: number };
  /** What was said before, to change it. */
  saved: OverspendNote | null;
  onDone: Done;
};

/** "Why did it happen?": a short explanation of an overspend, for the person's own eyes. */
export function WhyDialog({ onClose, item, saved, onDone }: Props) {
  const [when, setWhen] = useState<'choice' | 'later'>(saved && !saved.later ? 'choice' : 'later');
  const [avoid, setAvoid] = useState(saved?.avoidability ?? 'unavoidable');
  const [note, setNote] = useState(saved?.note ?? '');
  const id = useId();
  const { run, busy, error } = useWalletWriter();

  const save = async () => {
    const { ok } = await run((uid, ctx) => explainOverspend(uid, item, { later: when === 'later', avoidability: avoid, note }, saved?.id ?? null, ctx));
    if (!ok) return;
    onDone('Saved why it happened');
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Why did it happen?" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {item.name}, {amount(item.over)} over plan in {monthWord(item.month)}
        </p>
        <Segmented
          label="When did you know?"
          value={when}
          onChange={setWhen}
          options={[
            { value: 'choice', label: 'A choice at the time' },
            { value: 'later', label: 'Noticed later' },
          ]}
        />
        <Segmented
          label="Could it have been avoided?"
          value={avoid}
          onChange={setAvoid}
          options={[
            { value: 'avoidable', label: 'Yes' },
            { value: 'unavoidable', label: 'No' },
            { value: 'partly', label: 'Not sure' },
          ]}
        />
        <div>
          <label htmlFor={id}>
            <p className={styles.label}>What happened?</p>
          </label>
          <textarea id={id} className={styles.area} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <p className={styles.hint}>This is only for you.</p>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}
