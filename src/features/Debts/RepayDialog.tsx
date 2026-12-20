'use client';

import { useState } from 'react';
import { amount, AmountBox, amountOfEntry, dayKeyOf, fcfa, payDebt, repayPreview, settlesScheduled, useWalletWriter, type DebtView, Actions, Sums, type Done } from '@/src/entities/Money';
import { DateField, Dialog, TextField } from '@/src/shared/ui';
import { toDate, WalletField } from './fields';
import styles from './Debts.module.css';

type Props = {
  onClose: () => void;
  now: Date;
  debt: DebtView;
  wallets: { id: string; name: string; balance: number; frozen: boolean }[];
  onDone: Done;
};

/** Record a repayment: filled in with the next planned one, showing how it splits. */
export function RepayDialog({ onClose, now, debt: v, wallets, onDone }: Props) {
  const owed = v.side === 'owed';
  const [text, setText] = useState(v.next ? String(v.next.amount) : '');
  const [day, setDay] = useState(dayKeyOf(now));
  const [walletId, setWalletId] = useState<string | null>(v.next ? v.next.walletId : v.source.walletId);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const on = toDate(day);
  const after = repayPreview(v.source, n, on);
  const wallet = wallets.find((w) => w.id === walletId);
  // Money that went through a wallet comes back through one.
  const needsWallet = v.source.walletId !== null;
  const planned = Boolean(v.next && !v.next.scheduledId && Math.abs(v.next.amount - n) < 0.5);

  const problem =
    n <= 0
      ? 'Type the amount.'
      : on > now
        ? 'The date is still to come. Plan a repayment instead.'
        : on < v.source.startDate && dayKeyOf(on) !== dayKeyOf(v.source.startDate)
          ? 'That is before the debt began.'
          : n > after.owed + 0.5
            ? `Only ${fcfa(after.owed)} is left.`
            : needsWallet && !wallet
              ? `Choose the wallet it ${owed ? 'went into' : 'was paid from'}.`
              : !owed && wallet && n > wallet.balance + 0.5
                ? `${wallet.name} has only ${fcfa(wallet.balance)}.`
                : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok, value } = await run((uid, ctx) => payDebt(uid, v.id, { amount: n, date: on, walletId, note, scheduledId: settlesScheduled(v, n), planned }, ctx));
    if (!ok) return;
    onDone(after.left <= 0.5 ? `${v.name} is paid off` : `${amount(n)} recorded. ${amount(after.left)} left`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={owed ? 'Record money back' : 'Record a repayment'} phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>{[v.name, v.lender].filter(Boolean).join(', ')}</p>
        <AmountBox value={text} onChange={setText} note={v.next && n === v.next.amount ? `The next planned repayment. Change it if ${owed ? 'they' : 'you'} paid a different amount.` : undefined} />
        <div className={styles.pair}>
          <DateField label="Date" value={day} onChange={setDay} />
          <WalletField label={owed ? 'Went into' : 'Paid from'} value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} none={needsWallet ? undefined : 'No wallet'} />
        </div>
        {n > 0 && n <= after.owed + 0.5 && (
          <div>
            <p className={styles.label}>{v.source.terms ? 'How it is split' : 'After this'}</p>
            <Sums
              lines={[
                ...(v.source.terms
                  ? ([
                      ['To interest', after.toInterest],
                      [`To the amount ${owed ? 'lent' : 'borrowed'}`, after.toPrincipal],
                    ] as [string, number][])
                  : []),
                ['Left after this', after.left],
              ]}
            />
          </div>
        )}
        <TextField label="Notes" value={note} autoComplete="off" placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {owed ? 'Save' : 'Save repayment'}
        </Actions>
      </div>
    </Dialog>
  );
}
