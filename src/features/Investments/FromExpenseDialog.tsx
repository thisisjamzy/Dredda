'use client';

// An expense already recorded as money put into an investment (James, 25
// December 2026): a new investment whose capital is this expense, or one
// already in Dredda. No wallet moves; the money left when it was recorded.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Actions,
  amount,
  AmountField,
  amountOfEntry,
  dayKeyOf,
  EVERY_OPTIONS,
  firstReturnAfter,
  formStyles as styles,
  investmentFromExpense,
  investmentView,
  linkExpenseToInvestment,
  Optional,
  toDate,
  useInvestments,
  useWalletWriter,
  WalletField,
  type Done,
  type Every,
} from '@/src/entities/Money';
import { DateField, Dialog, Segmented, Select, TextField } from '@/src/shared/ui';

type Props = {
  onClose: () => void;
  expense: { id: string; title: string; amount: number; date: Date; walletName: string };
  onDone: Done;
};

export function FromExpenseDialog({ onClose, expense, onDone }: Props) {
  const router = useRouter();
  const { investments, wallets, now } = useInvestments();
  const open = investments.filter((i) => !i.closed);
  const [way, setWay] = useState<'new' | 'existing'>('new');
  const [name, setName] = useState(expense.title);
  const [runBy, setRunBy] = useState('');
  const [existing, setExisting] = useState<string>('');
  const [planned, setPlanned] = useState(false);
  const [each, setEach] = useState('');
  const [every, setEvery] = useState<Every>('month');
  const [into, setInto] = useState<string | null>(null);
  const [first, setFirst] = useState(dayKeyOf(firstReturnAfter(expense.date, 'month')));
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(each);
  const chosen = open.find((i) => i.id === existing);

  const problem =
    way === 'existing'
      ? !chosen
        ? 'Choose the investment it was put into.'
        : null
      : !name.trim()
        ? 'Give it a name.'
        : planned && n <= 0
          ? 'Type the amount of each return, or turn expected returns off.'
          : planned && !into
            ? 'Choose the wallet returns are paid into.'
            : planned && toDate(first) < new Date(expense.date.getFullYear(), expense.date.getMonth(), expense.date.getDate())
              ? 'The first return is before the money went in.'
              : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    if (way === 'existing' && chosen) {
      const { ok, value } = await run((uid) => linkExpenseToInvestment(uid, chosen.id, expense.id));
      if (!ok) return;
      onDone(`${amount(expense.amount)} counts as put into ${chosen.name}`, value ?? undefined);
      onClose();
      return;
    }
    const plan = planned ? { mode: 'fixed' as const, value: n, every, first: toDate(first), from: toDate(first), walletId: into } : null;
    const { ok, value } = await run((uid, ctx) => investmentFromExpense(uid, { id: expense.id, date: expense.date }, { name, runBy, notes: '', plan }, ctx));
    if (!ok) return;
    onDone(`${name.trim()} is an investment now`, value?.undo);
    onClose();
    if (value) router.push(`/investments/${encodeURIComponent(value.id)}`);
  };

  return (
    <Dialog open onClose={onClose} title="Turn into an investment" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {amount(expense.amount)} from {expense.walletName}, {expense.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, becomes the money put in. Your wallets stay as they are.
        </p>
        <Segmented
          label="Which investment"
          value={way}
          options={[
            { value: 'new', label: 'A new investment' },
            { value: 'existing', label: 'One I have' },
          ]}
          onChange={setWay}
        />
        {way === 'existing' ? (
          open.length === 0 ? (
            <p className={styles.note}>You have no open investment yet. Make a new one.</p>
          ) : (
            <>
              <Select
                showLabel
                label="Investment"
                value={existing}
                display={chosen ? undefined : 'Choose an investment'}
                options={open.map((i) => ({ value: i.id, label: i.name }))}
                onChange={setExisting}
              />
              {chosen && <p className={styles.note}>{(() => { const v = investmentView(chosen, now); return v.putIn > 0.5 ? `${chosen.name} has ${amount(v.putIn)} put in. This adds ${amount(expense.amount)}.` : `${chosen.name} has nothing put in yet. This becomes its capital.`; })()}</p>}
            </>
          )
        ) : (
          <>
            <div className={styles.pair}>
              <TextField label="Name" value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
              <TextField label="Run by" value={runBy} autoComplete="off" placeholder="Optional" onChange={(e) => setRunBy(e.target.value)} />
            </div>
            <Optional title="Expected returns" note="Dredda checks each return against this, so you see when one is late" on={planned} onChange={setPlanned}>
              <div className={styles.pair}>
                <AmountField label="Amount each time" value={each} onChange={setEach} />
                <Select showLabel label="Every" value={every} options={EVERY_OPTIONS} onChange={(e) => { setEvery(e); setFirst(dayKeyOf(firstReturnAfter(expense.date, e))); }} />
                <WalletField label="Paid into" value={into} onChange={setInto} wallets={wallets.filter((w) => !w.frozen)} />
                <DateField label="First return" value={first} onChange={setFirst} />
              </div>
            </Optional>
          </>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {way === 'existing' ? 'Add to the investment' : 'Make the investment'}
        </Actions>
      </div>
    </Dialog>
  );
}
