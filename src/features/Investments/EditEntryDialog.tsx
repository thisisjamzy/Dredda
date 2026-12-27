'use client';

// Edit one of an investment's entries (James, 27 December 2026): amount, day,
// wallet and note. Wallets and months follow, as for any edit.

import { useState } from 'react';
import { Actions, amountOfEntry, AmountField, dayKeyOf, editInvestmentEntry, ENTRY_TITLE_OF, formStyles as styles, toDate, useWalletWriter, WalletField, type Done, type InvestmentEntry } from '@/src/entities/Money';
import { DateField, Dialog, TextField } from '@/src/shared/ui';

type Props = {
  onClose: () => void;
  entry: InvestmentEntry;
  investmentName: string;
  wallets: { id: string; name: string; frozen: boolean }[];
  now: Date;
  onDone: Done;
};

export function EditEntryDialog({ onClose, entry, investmentName, wallets, now, onDone }: Props) {
  const [text, setText] = useState(String(entry.amount));
  const [day, setDay] = useState(dayKeyOf(entry.date));
  const [walletId, setWalletId] = useState<string | null>(entry.walletId);
  const [note, setNote] = useState(entry.note);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const problem = n <= 0 ? 'Type the amount.' : !walletId ? 'Choose the wallet.' : toDate(day) > now ? 'The day is after today.' : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    // Keep the clock time it was recorded at, on the new day.
    const date = toDate(day);
    date.setHours(entry.date.getHours(), entry.date.getMinutes(), 0, 0);
    const { ok } = await run((uid, ctx) => editInvestmentEntry(uid, entry.id, { amount: n, date, walletId: walletId!, note }, ctx));
    if (!ok) return;
    onDone(`${ENTRY_TITLE_OF[entry.part]} changed`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={`Edit ${ENTRY_TITLE_OF[entry.part].toLowerCase()}`} phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>{investmentName}</p>
        <div className={styles.pair}>
          <AmountField label="Amount" value={text} onChange={setText} />
          <DateField label="Day" value={day} onChange={setDay} />
          <WalletField label={entry.part === 'return' || entry.part === 'closing' ? 'Into wallet' : 'From wallet'} value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen || w.id === entry.walletId)} />
          <TextField label="Note" value={note} autoComplete="off" placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
        </div>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}
