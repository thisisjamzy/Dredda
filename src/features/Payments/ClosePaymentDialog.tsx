'use client';

import { addMonths } from '@/src/core/shared/budget/monthBudget';
import { Actions, amount, closePayment, monthWord, shortDay, Sums, useWalletWriter, type Done, type PlannedPayment } from '@/src/entities/Money';
import { Dialog } from '@/src/shared/ui';
import styles from './Payments.module.css';

/** "Close for this month?": the item ends at what is paid so far. */
export function ClosePaymentDialog({ onClose, payment: p, onDone }: { onClose: () => void; payment: PlannedPayment; onDone: Done }) {
  const word = monthWord(p.month);
  const { run, busy, error } = useWalletWriter();
  const planned = p.item?.available ?? p.amount;
  const paid = p.item?.actual ?? 0;

  const save = async () => {
    const { ok, value } = await run((uid, ctx) => closePayment(uid, p, ctx));
    if (!ok) return;
    onDone(`${p.name} closed for ${word}`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Close for this month?" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {p.name}, due {(p.date ? shortDay(p.date) : 'this month')}
        </p>
        <Sums
          lines={[
            [`Planned for ${word}`, planned],
            ['Paid so far', paid],
            ['Closes at', paid],
          ]}
        />
        <p className={styles.text}>
          The {amount(planned - paid)} goes back into what is left in {p.group} for {word}.{p.recurring ? ` ${monthWord(addMonths(p.month, 1))} is not changed.` : ''}
        </p>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error}>
          Close for {word}
        </Actions>
      </div>
    </Dialog>
  );
}
