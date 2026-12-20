'use client';

import { useState } from 'react';
import { ArrowRight, Repeat } from 'lucide-react';
import { amount, AmountBox, amountOfEntry, dateOfDay, dayKeyOf, fcfa, recordWalletMove, typedAmount, useWalletWriter, type MovePair } from '@/src/entities/Money';
import { DateField, Dialog, PressButton, TextField } from '@/src/shared/ui';
import { Actions, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Props = { onClose: () => void; pair: MovePair; month: string; now: Date; onOther: () => void; onDone: Done };

/** "Record a move": the transfer, once it has been made. Dredda never works out its charge. */
export function RecordMoveDialog({ onClose, pair, month, now, onOther, onDone }: Props) {
  const [text, setText] = useState(String(pair.left));
  const [charge, setCharge] = useState('');
  const [day, setDay] = useState(dayKeyOf(now));
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const date = dateOfDay(day);
  const ahead = Boolean(date && date > now);

  const save = async () => {
    if (!date) return;
    const { ok } = await run((uid) => recordWalletMove(uid, { fromId: pair.fromId, toId: pair.toId, amount: n, charge: amountOfEntry(charge), date, month, savings: pair.kind === 'savings', items: pair.items }));
    if (!ok) return;
    onDone(`${fcfa(n)} moved to ${pair.toName}`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Record a move" phone="page">
      <div className={styles.body}>
        <AmountBox value={text} onChange={setText} note={n === pair.left ? 'Filled in from Money to move' : `${amount(pair.left)} still to move`} />
        <div className={styles.wallets}>
          <span className={styles.wallet}>{pair.fromName}</span>
          <span className={styles.arrow}>
            <ArrowRight size={16} aria-label="to" />
          </span>
          <span className={styles.wallet}>{pair.toName}</span>
        </div>
        <div className={styles.pair}>
          <TextField label="Charge" inputMode="decimal" value={charge} placeholder="0" suffix="FCFA" onChange={(e) => setCharge(typedAmount(e.target.value))} />
          <DateField label="Date" value={day} onChange={setDay} align="end" />
        </div>
        <p className={styles.hint}>Dredda does not work out charges. Type what the transfer cost you.</p>
        <PressButton className={styles.link} onClick={onOther}>
          <Repeat size={16} aria-hidden />
          Paid another way
        </PressButton>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error ?? (ahead ? 'Choose the day it was moved, not one still to come.' : null)} disabled={n <= 0 || !date || ahead}>
          Save transfer
        </Actions>
      </div>
    </Dialog>
  );
}
