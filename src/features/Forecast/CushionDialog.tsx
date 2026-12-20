'use client';

import { useState } from 'react';
import { Actions, amount, AmountBox, saveCushion, useWalletWriter, type Done } from '@/src/entities/Money';
import { Dialog, PressButton } from '@/src/shared/ui';
import styles from './Forecast.module.css';

/** "Your cushion": the least you want left at the end of a month. */
export function CushionDialog({ cushion, onClose, onDone }: { cushion: number; onClose: () => void; onDone: Done }) {
  const [text, setText] = useState(String(Math.round(cushion)));
  const { run, busy, error } = useWalletWriter();
  const save = async (value: number | null) => {
    const { ok } = await run((uid) => saveCushion(uid, value));
    if (!ok) return;
    onDone(value === null ? 'Your cushion follows your must-have spending again' : `Your cushion is now ${amount(value)}`);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title="Your cushion" phone="page">
      <div className={styles.body}>
        <p className={styles.small}>The least you want left at the end of a month. Forecast marks the months that end below it.</p>
        <AmountBox value={text} onChange={setText} />
        <PressButton className={styles.link} onClick={() => save(null)} disabled={busy}>
          Use a month of must-have spending instead
        </PressButton>
        <Actions onCancel={onClose} onSave={() => save(Number(text))} busy={busy} error={error} disabled={text === ''}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}
