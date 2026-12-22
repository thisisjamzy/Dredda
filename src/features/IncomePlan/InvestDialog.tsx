'use client';

import { useState } from 'react';
import { addMonths, monthKeyOf, type ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { Actions, amount, AmountBox, amountOfEntry, dayKeyOf, EVERY_OPTIONS, formStyles, monthWord, Note, Optional, shortDay, toDate, turnIntoInvestment, useWalletWriter, WalletField, type Done, type IncomeReceipt, type InvestmentPlan } from '@/src/entities/Money';
import { DateField, Dialog, Segmented, Select, TextField } from '@/src/shared/ui';

const PER_MONTH: Record<InvestmentPlan['every'], number> = { day: 30, week: 52 / 12, month: 1, year: 1 / 12 };

type Props = {
  onClose: () => void;
  now: Date;
  income: { id: string; bucketId: string | null; name: string; amount: number; every: InvestmentPlan['every']; walletId: string | null; next: Date; sub: string };
  receipts: IncomeReceipt[];
  /** What it pays for, as planned next month. */
  plan: ItemMonth[];
  wallets: { id: string; name: string; frozen: boolean }[];
  onDone: Done;
  onSaved: (id: string) => void;
};

/** Turn into an investment (design page Income): an income that came from money put in before, with that money added now. */
export function InvestDialog({ onClose, now, income, receipts, plan, wallets, onDone, onSaved }: Props) {
  const total = receipts.reduce((s, r) => s + r.amount, 0);
  const oldest = receipts.reduce<Date | null>((a, r) => (!a || r.date < a ? r.date : a), null);
  const [text, setText] = useState('');
  const [name, setName] = useState(income.name);
  const [runBy, setRunBy] = useState('');
  const [day, setDay] = useState(dayKeyOf(oldest ?? now));
  const [from, setFrom] = useState<'before' | 'wallet'>('before');
  const [walletId, setWalletId] = useState<string | null>(null);
  const [past, setPast] = useState(true);
  const [each, setEach] = useState(String(Math.round(income.amount)));
  const [every, setEvery] = useState(income.every);
  const [next, setNext] = useState(dayKeyOf(income.next));
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const value = amountOfEntry(each);
  const problem = n <= 0 ? 'Type what you put in at the start.' : !name.trim() ? 'Give it a name.' : !day || toDate(day) > now ? 'Choose the day it started.' : from === 'wallet' && !walletId ? 'Choose the wallet it came from.' : value <= 0 ? 'Type what each return brings.' : !next ? 'Choose the next return.' : null;

  const back = past ? total : 0;
  const perMonth = value * (PER_MONTH[every] ?? 1);
  const wait = n > back && perMonth > 0 ? Math.ceil((n - back) / perMonth) : 0;
  const by = wait > 0 && wait < 600 ? monthWord(addMonths(monthKeyOf(now), wait), true) : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const first = toDate(next);
    const start = toDate(day);
    const { ok, value: made } = await run((uid, ctx) =>
      turnIntoInvestment(
        uid,
        income,
        {
          draft: { name, runBy, notes: '', amount: n, startDate: start, walletId: from === 'wallet' ? walletId : null, endDate: null, capitalBackOn: null, already: from === 'before' ? { returned: 0 } : null, plan: { mode: 'fixed', value, every, first, from: first, walletId: income.walletId } },
          countPast: past && total > 0,
          from: monthKeyOf(first),
          plan,
        },
        ctx,
      ),
    );
    if (!ok) return;
    onDone(`${name.trim()} is now an investment`, made?.undo);
    onClose();
    if (made) onSaved(made.id);
  };

  return (
    <Dialog open onClose={onClose} title="Turn into an investment" phone="page">
      <div className={formStyles.body}>
        <p className={formStyles.lead}>{income.sub}</p>
        <AmountBox label="What you put in at the start" value={text} onChange={setText} />
        <div className={formStyles.pair}>
          <DateField label="Started on" value={day} onChange={setDay} />
          <TextField label="Run by" value={runBy} autoComplete="off" placeholder="You, or their name" onChange={(e) => setRunBy(e.target.value)} />
        </div>
        <TextField label="Investment name" value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        <Segmented
          label="Where the money came from"
          value={from}
          onChange={setFrom}
          options={[
            { value: 'before', label: 'Before Dredda' },
            { value: 'wallet', label: 'From a wallet' },
          ]}
        />
        {from === 'wallet' && <WalletField label="Wallet" value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} />}
        <Note>{from === 'before' ? 'Your wallets stay as they are. This only records what you spent back then.' : `${n > 0 ? amount(n) : 'The money'} leaves the wallet on the day it started.`}</Note>
        {total > 0 && oldest && (
          <Optional title="Count past payments as returns" note={`${receipts.length} ${receipts.length === 1 ? 'payment' : 'payments'} since ${shortDay(oldest)} ${oldest.getFullYear()}, ${amount(total)} in all`} on={past} onChange={setPast}>
            <p className={formStyles.note}>They stay in the months they came in.</p>
          </Optional>
        )}
        <div className={formStyles.pair}>
          <TextField label="Each return" inputMode="numeric" suffix="FCFA" value={each ? amount(value) : ''} onChange={(e) => setEach(e.target.value.replace(/\D/g, ''))} />
          <Select showLabel label="Every" value={every} options={EVERY_OPTIONS} onChange={setEvery} />
          <DateField label="Next return" value={next} onChange={setNext} />
        </div>
        {n > 0 && (
          <Note>
            {back > 0 ? `${amount(Math.min(back, n))} of ${amount(n)} is already back. ` : ''}
            {by ? `At ${amount(value)} each time, the rest is back by about ${by}. ` : back >= n ? 'All of it is back, so every return from here is profit. ' : ''}
            Its plan stays the same.
          </Note>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Turn into investment
        </Actions>
      </div>
    </Dialog>
  );
}
