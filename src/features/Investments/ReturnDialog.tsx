'use client';

import { useState } from 'react';
import { Actions, amount, AmountBox, amountOfEntry, answers, dayKeyOf, formStyles as styles, recordReturn, returnPreview, shortDay, Sums, toDate, useWalletWriter, WalletField, type Done, type ExpectedReturn, type InvestmentView } from '@/src/entities/Money';
import { DateField, Dialog, TextField } from '@/src/shared/ui';

type Props = {
  onClose: () => void;
  now: Date;
  investment: InvestmentView;
  /** The expected return it was opened for; the one due on the chosen date when absent. */
  due?: ExpectedReturn | null;
  wallets: { id: string; name: string; frozen: boolean }[];
  onDone: Done;
};

/** Record a return: filled in with the one expected, showing what it does. */
export function ReturnDialog({ onClose, now, investment: v, due: named, wallets, onDone }: Props) {
  const [day, setDay] = useState(dayKeyOf(now));
  const due = named ?? answers(v, day);
  // The amount expected, until another one is typed.
  const [typed, setText] = useState<string | null>(null);
  const text = typed ?? (due ? String(due.amount) : '');
  const [walletId, setWalletId] = useState<string | null>(due?.walletId ?? v.source.plan?.walletId ?? null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const on = toDate(day);
  const after = returnPreview(v, n);
  const problem = n <= 0 ? 'Type the amount that came in.' : on > now ? 'The date is still to come.' : day < dayKeyOf(v.source.startDate) ? 'That is before the investment began.' : !walletId ? 'Choose the wallet it was paid into.' : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok, value } = await run((uid, ctx) => recordReturn(uid, v, { amount: n, date: on, walletId: walletId!, note, due: due?.key ?? null }, ctx));
    if (!ok) return;
    onDone(after.left <= 0.5 ? `${amount(n)} recorded. ${v.name} has paid back what you put in` : `${amount(n)} recorded. ${amount(after.left)} to recover`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Record a return" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>{[v.name, v.runBy].filter(Boolean).join(', ')}</p>
        <AmountBox value={text} onChange={setText} note={due ? `The return due on ${shortDay(due.date)}. Change it if a different amount came in.` : 'No return was due around this day, so it counts as an extra one.'} />
        <div className={styles.pair}>
          <DateField label="Date" value={day} onChange={setDay} />
          <WalletField label="Paid into" value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} />
        </div>
        {n > 0 && (
          <div>
            <p className={styles.label}>What this does</p>
            <Sums
              lines={[
                ['Returns so far', after.returned],
                ['Recovered', `${after.percent}%`],
                ['Still to recover', after.left],
              ]}
            />
          </div>
        )}
        <TextField label="Notes" value={note} autoComplete="off" placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Save return
        </Actions>
      </div>
    </Dialog>
  );
}
