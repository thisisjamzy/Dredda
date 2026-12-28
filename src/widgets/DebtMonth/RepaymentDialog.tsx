'use client';

// One planned debt repayment, from the Debt repayments page (issue 26):
// change its amount or date, move it to the next month, or take it out.

import { useState } from 'react';
import { AmountBox, amountOfEntry, changeRepayment, dropRepayment, monthWord, useWalletWriter, type DebtMonthLine, type Done } from '@/src/entities/Money';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { Button, DateField, Dialog } from '@/src/shared/ui';
import styles from './DebtMonth.module.css';

const pad = (n: number) => String(n).padStart(2, '0');
const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nextMonthDay = (d: Date) => {
  const last = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), last));
};

export function RepaymentDialog({ debt, line, onClose, onDone }: { debt: { id: string; name: string }; line: DebtMonthLine & { scheduledId: string }; onClose: () => void; onDone: Done }) {
  const [text, setText] = useState(String(Math.round(line.planned)));
  const [day, setDay] = useState(line.due ? toDay(line.due) : '');
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const date = day ? new Date(`${day}T00:00`) : null;
  const changed = Math.abs(n - line.planned) >= 0.5 || (date && line.due && toDay(date) !== toDay(line.due));
  const next = line.due ? nextMonthDay(line.due) : null;

  const act = async (write: (uid: string) => Promise<(u: string) => Promise<void>>, message: string) => {
    const { ok, value } = await run(write);
    if (!ok) return;
    onDone(message, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={debt.name} phone="page">
      <div className={styles.dialog}>
        <p className={styles.muted}>A planned repayment. Changing it here changes it on the debt too.</p>
        <AmountBox label="Amount" value={text} onChange={setText} />
        <DateField label="Due" value={day} onChange={setDay} />
        {error && <p className={styles.flag}>{error}</p>}
        <Button disabled={!changed || n <= 0 || !date || busy} loading={busy} onClick={() => act((uid) => changeRepayment(uid, debt.id, line.scheduledId, { amount: n, date: date! }), `${debt.name} changed`)}>
          Save changes
        </Button>
        {next && (
          <Button variant="outline" disabled={busy} onClick={() => act((uid) => changeRepayment(uid, debt.id, line.scheduledId, { date: next }), `${debt.name} moved to ${monthWord(monthKeyOf(next))}`)}>
            Move to {monthWord(addMonths(monthKeyOf(line.due!), 1))}
          </Button>
        )}
        <Button variant="outline" disabled={busy} onClick={() => act((uid) => dropRepayment(uid, debt.id, line.scheduledId), `${debt.name} taken out`)}>
          Take this repayment out
        </Button>
      </div>
    </Dialog>
  );
}
