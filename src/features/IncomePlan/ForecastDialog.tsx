'use client';

import { useMemo, useState } from 'react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { Actions, addIncomeForecast, addLoanForecast, amount, AmountBox, AmountField, amountOfEntry, CONFIDENCE_WORD, formStyles, loanName, NEW_LINE, repaymentDates, shortDay, toDate, useIncome, useWalletWriter, WalletField, type Confidence, type Done } from '@/src/entities/Money';
import { DateField, Dialog, Segmented, TextField } from '@/src/shared/ui';
import { ClockNote } from './ClockNote';
import { LeftBox, UsesEditor, type Open } from './UsesEditor';
import { usePlanUses } from './usePlanUses';

const nextMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate()));

/** Money that might come in (design page Income): a loan, a gift or a job, planned before it arrives and never counted until then. */
export function ForecastDialog({ onClose, now, onDone, onSaved }: { onClose: () => void; now: Date; onDone: Done; onSaved: (id: string) => void }) {
  const [kind, setKind] = useState<'loan' | 'other'>('loan');
  const [text, setText] = useState('');
  const [who, setWho] = useState('');
  const [day, setDay] = useState('');
  const [walletId, setWalletId] = useState<string | null>(null);
  const [each, setEach] = useState('');
  const [sure, setSure] = useState<Confidence>('likely');
  const [tried, setTried] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const date = useMemo(() => (day ? toDate(day) : null), [day]);
  const data = useIncome(date ? monthKeyOf(date) : null);
  const plan = usePlanUses(data.budget.items, NEW_LINE);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const left = n - plan.used;
  const loan = kind === 'loan';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const problem =
    n <= 0 ? 'Type the amount that might come.' : !who.trim() ? (loan ? 'Say who it comes from.' : 'Say what it is.') : !date ? 'Choose the day you expect it.' : date < today ? 'Choose today or a later day.' : !loan && !walletId ? 'Choose the wallet it would go into.' : left < -0.5 ? `The plan uses ${amount(-left)} more than might come.` : null;

  const save = async () => {
    setTried(true);
    if (problem || !date) return;
    const draft = { amount: n, date, walletId, confidence: sure, changes: plan.changes };
    const { ok, value } = await run((uid, ctx) => (loan ? addLoanForecast(uid, { ...draft, lender: who.trim(), repayments: repaymentDates(n, amountOfEntry(each), nextMonth(date)) }, ctx) : addIncomeForecast(uid, { ...draft, name: who.trim() }, ctx)));
    if (!ok) return;
    onDone(`${loan ? loanName('', who) : who.trim()} might come on ${shortDay(date)}`);
    onClose();
    if (value) onSaved(value);
  };

  return (
    <Dialog open onClose={open ? () => {} : onClose} title="Money that might come in" phone="page">
      <div className={formStyles.body}>
        <p className={formStyles.lead}>Plan it now, before it arrives</p>
        <Segmented
          quiet
          label="What it is"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'loan', label: 'A loan' },
            { value: 'other', label: 'Something else' },
          ]}
        />
        <AmountBox label="Amount that might come" value={text} onChange={setText} />
        <div className={formStyles.pair}>
          <TextField label={loan ? 'From' : 'What it is'} value={who} autoComplete="off" placeholder={loan ? 'Their name' : 'A gift, a job'} onChange={(e) => setWho(e.target.value)} />
          <DateField label="Expected on" value={day} onChange={setDay} placeholder="Choose" align="end" />
          <WalletField label="Into" value={walletId} onChange={setWalletId} wallets={data.wallets.filter((w) => !w.frozen)} none={loan ? 'Decide later' : undefined} />
          {loan && <AmountField label="Pay back each month" value={each} onChange={setEach} />}
        </div>
        <Segmented label="How sure are you?" value={sure} onChange={setSure} options={(['confirmed', 'likely', 'uncertain'] as const).map((value) => ({ value, label: CONFIDENCE_WORD[value] }))} />
        {date && n > 0 && !data.loading && (
          <>
            <LeftBox label="Left to plan" note={`of ${amount(n)} if it comes`} left={left} />
            <UsesEditor title="What it would pay for" data={data} lineId={NEW_LINE} total={n} plan={plan} open={open} onOpen={setOpen} />
          </>
        )}
        <ClockNote>{loan ? 'This is a forecast. It joins your income, and becomes a debt, only on the day it arrives.' : 'This is a forecast. It joins your income only on the day it arrives.'}</ClockNote>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Save forecast
        </Actions>
      </div>
    </Dialog>
  );
}
