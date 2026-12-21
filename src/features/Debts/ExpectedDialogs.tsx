'use client';

import { useState } from 'react';
import { addExpectedLoan, AmountBox, debtFundingKey, amountOfEntry, dayKeyOf, loanCameIn, loanName, loanNotComing, removeExpectedLoan, shortDay, useWalletWriter, type DebtSource, Actions, type Done, Note, toDate, WalletField, formStyles as styles } from '@/src/entities/Money';
import { DateField, Dialog, PressButton, Segmented, TextField } from '@/src/shared/ui';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { LoanPurposeDialog, LoanPurposeList, toggled, useLoanBaskets } from './LoanPurpose';

type Wallets = { id: string; name: string; frozen: boolean }[];

/** Expected loan: money you will borrow, not counted until it arrives. */
export function ExpectedLoanDialog({ onClose, now, wallets, onDone }: { onClose: () => void; now: Date; wallets: Wallets; onDone: Done }) {
  const [text, setText] = useState('');
  const [lender, setLender] = useState('');
  const [name, setName] = useState('');
  const [day, setDay] = useState('');
  const [walletId, setWalletId] = useState<string | null>(null);
  const [status, setStatus] = useState<'expected' | 'confirmed'>('expected');
  const [tried, setTried] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  // The baskets of the month it is expected in; this month until a day is chosen.
  const month = day ? monthKeyOf(toDate(day)) : monthKeyOf(now);
  const { baskets, loading } = useLoanBaskets(month, null);
  const picks = baskets.filter((b) => ticked.has(b.bucketId)).flatMap((b) => b.picks);
  const problem = n <= 0 ? 'Type the amount you expect.' : !lender.trim() && !name.trim() ? 'Say who it comes from.' : !day ? 'Choose the day you expect it.' : toDate(day) < new Date(now.getFullYear(), now.getMonth(), now.getDate()) ? 'Choose today or a later day.' : null;
  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok } = await run((uid, ctx) => addExpectedLoan(uid, { amount: n, name, lender, date: toDate(day), walletId, confirmed: status === 'confirmed', notes: '', picks }, ctx));
    if (!ok) return;
    onDone(`${loanName(name, lender)} expected on ${shortDay(toDate(day))}`);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title="Expected loan" phone="page">
      <div className={styles.body}>
        <AmountBox value={text} onChange={setText} note="Amount you expect" />
        <div className={styles.pair}>
          <TextField label="From" value={lender} autoComplete="off" placeholder="Their name" onChange={(e) => setLender(e.target.value)} />
          <DateField label="Expected on" value={day} onChange={setDay} placeholder="Choose" align="end" />
          <WalletField label="Into" value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} none="Decide later" />
          <TextField label="Name" value={name} autoComplete="off" placeholder={loanName('', lender)} onChange={(e) => setName(e.target.value)} />
        </div>
        <Segmented
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'expected', label: 'Expected' },
            { value: 'confirmed', label: 'Confirmed' },
          ]}
        />
        <LoanPurposeList baskets={baskets} ticked={ticked} onToggle={(id) => setTicked((t) => toggled(t, id))} loan={n} loading={loading} />
        <Note>Nothing is added to your wallets or your debts yet. When it arrives, tell Dredda and it creates the debt for you.</Note>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}

/** An expected loan: it came in, it is not coming, or remove it. */
export function LoanCameInDialog({ onClose, now, loan, wallets, onDone }: { onClose: () => void; now: Date; loan: DebtSource; wallets: Wallets; onDone: Done }) {
  const [text, setText] = useState(String(loan.expected?.amount ?? ''));
  const [day, setDay] = useState(dayKeyOf(now));
  const [walletId, setWalletId] = useState<string | null>(loan.expected?.walletId ?? null);
  const [tried, setTried] = useState(false);
  const [purpose, setPurpose] = useState(false);
  const linked = useLoanBaskets(monthKeyOf(loan.expected?.date ?? loan.startDate), debtFundingKey(loan.id)).baskets.filter((b) => b.linked).flatMap((b) => b.picks);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const problem = n <= 0 ? 'Type the amount that came in.' : toDate(day) > now ? 'The date is still to come.' : !walletId ? 'Choose the wallet it went into.' : null;
  const finish = async (message: string, write: Parameters<typeof run>[0]) => {
    const { ok } = await run(write);
    if (!ok) return;
    onDone(message);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title={loan.name} phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>{loan.expected ? `Expected on ${shortDay(loan.expected.date)}${loan.lender ? `, from ${loan.lender}` : ''}` : loan.lender}</p>
        <PressButton className={styles.link} onClick={() => setPurpose(true)}>
          What it pays for
        </PressButton>
        <AmountBox value={text} onChange={setText} note="What came in" />
        <div className={styles.pair}>
          <DateField label="Date" value={day} onChange={setDay} />
          <WalletField label="Went into" value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} />
        </div>
        <Note>Saving adds the money to the wallet and the loan to your debts.</Note>
        <Actions
          onCancel={onClose}
          onSave={() => {
            setTried(true);
            if (!problem) void finish(`${loan.name} is now one of your debts`, (uid, ctx) => loanCameIn(uid, loan.id, { amount: n, date: toDate(day), accountId: walletId! }, ctx));
          }}
          busy={busy}
          error={tried && problem ? problem : error}
        >
          It came in
        </Actions>
        <div className={styles.pair}>
          <PressButton className={styles.link} disabled={busy} onClick={() => void finish(`${loan.name} will not come`, (uid) => loanNotComing(uid, loan.id))}>
            It is not coming
          </PressButton>
          <PressButton className={styles.link} disabled={busy} onClick={() => void finish(`${loan.name} removed`, (uid, ctx) => removeExpectedLoan(uid, loan.id, ctx, linked))}>
            Remove it
          </PressButton>
        </div>
      </div>
      {purpose && <LoanPurposeDialog loan={loan} onClose={() => setPurpose(false)} onDone={onDone} />}
    </Dialog>
  );
}
