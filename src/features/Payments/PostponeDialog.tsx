'use client';

import { useMemo, useState } from 'react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { Actions, laterDay, moveProblem, moveWords, paymentMarks, postponePayment, shortDay, startOfDay, usePayments, useWalletWriter, type Done, type PlannedPayment } from '@/src/entities/Money';
import { Dialog, MonthCalendar } from '@/src/shared/ui';
import styles from './Payments.module.css';

/** "Postpone": another day for one payment, with the other payments of that month as dots. */
export function PostponeDialog({ onClose, payment: p, now, onDone }: { onClose: () => void; payment: PlannedPayment; now: Date; onDone: Done }) {
  const [to, setTo] = useState(() => laterDay(p, now));
  const [shown, setShown] = useState(() => new Date(to.getFullYear(), to.getMonth(), 1));
  const month = monthKeyOf(shown);
  const { payments } = usePayments(month);
  const marks = useMemo(() => paymentMarks(payments.filter((x) => x.key !== p.key), month), [payments, month, p.key]);
  const { run, busy, error } = useWalletWriter();
  const problem = moveProblem(p, to);

  const save = async () => {
    const { ok, value } = await run((uid) => postponePayment(uid, p, to));
    if (!ok) return;
    onDone(`${p.name} moved to ${shortDay(to)}`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Postpone" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {p.name}, due {(p.date ? shortDay(p.date) : 'this month')}
        </p>
        <MonthCalendar
          year={shown.getFullYear()}
          month={shown.getMonth()}
          today={now}
          marks={marks}
          chosen={to}
          from={startOfDay(now)}
          onDay={setTo}
          onMonth={(d) => setShown((m) => new Date(m.getFullYear(), m.getMonth() + d, 1))}
          legend="none"
        />
        <p className={styles.note}>{problem ?? moveWords(p, to)}</p>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error} disabled={Boolean(problem)}>
          Move to {shortDay(to)}
        </Actions>
      </div>
    </Dialog>
  );
}
