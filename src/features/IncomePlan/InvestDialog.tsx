'use client';

import { useState } from 'react';
import { addMonths, monthKeyOf, type ItemMonth } from '@/src/core/shared/budget/monthBudget';
import {
  Actions,
  amount,
  AmountBox,
  amountOfEntry,
  dayKeyOf,
  EVERY_OPTIONS,
  expectedDays,
  firstReturnAfter,
  formStyles,
  A_MONTH,
  matchReturns,
  monthWord,
  nextReturn,
  Note,
  Optional,
  pastChoices,
  PastReturns,
  pastTotals,
  shortDay,
  toDate,
  turnIntoInvestment,
  useWalletWriter,
  WalletField,
  type Done,
  type IncomeReceipt,
  type InvestmentPlan,
  type PaidInto,
  type PastState,
} from '@/src/entities/Money';
import { DateField, Dialog, Segmented, Select, TextField } from '@/src/shared/ui';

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

/** Turn into an investment (design page Income): an income that came from money put in before, with that money added now
 *  and every past payout accounted for: recorded, never recorded, missed or still owed. */
export function InvestDialog({ onClose, now, income, receipts, plan, wallets, onDone, onSaved }: Props) {
  const total = receipts.reduce((s, r) => s + r.amount, 0);
  const oldest = receipts.reduce<Date | null>((a, r) => (!a || r.date < a ? r.date : a), null);
  const [text, setText] = useState('');
  const [name, setName] = useState(income.name);
  const [runBy, setRunBy] = useState('');
  const [day, setDay] = useState(dayKeyOf(oldest ?? now));
  const [from, setFrom] = useState<'before' | 'wallet'>('before');
  const [walletId, setWalletId] = useState<string | null>(null);
  const [past, setPast] = useState(total > 0);
  const [each, setEach] = useState(String(Math.round(income.amount)));
  const [every, setEvery] = useState(income.every);
  // The first payout ever, until a day is chosen: the oldest one recorded, else one step after the start.
  const [chosenFirst, setFirst] = useState<string | null>(null);
  const [next, setNext] = useState(dayKeyOf(income.next));
  const [all, setAll] = useState<PastState>('owed');
  const [own, setOwn] = useState<Record<string, PastState>>({});
  const [typed, setTyped] = useState<Record<string, number>>({});
  const [into, setInto] = useState<PaidInto>({ where: 'before', walletId: income.walletId });
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const value = amountOfEntry(each);
  const first = chosenFirst ?? (oldest ? dayKeyOf(oldest) : day ? dayKeyOf(firstReturnAfter(toDate(day), every)) : '');

  const matched = past && first ? matchReturns(expectedDays(toDate(first), every, now), receipts, every, value) : null;
  const choices = pastChoices(matched?.open ?? [], all, own, typed, value);
  const sums = pastTotals(choices);
  const toWallet = into.where === 'wallet';
  const upcoming = past && first ? nextReturn(toDate(first), every, now) : next ? toDate(next) : null;

  const problem =
    n <= 0
      ? 'Type what you put in at the start.'
      : !name.trim()
        ? 'Give it a name.'
        : !day || toDate(day) > now
          ? 'Choose the day it started.'
          : from === 'wallet' && !walletId
            ? 'Choose the wallet it came from.'
            : value <= 0
              ? 'Type what each return brings.'
              : past && (!first || first < day)
                ? 'The first return is before it started.'
                : !upcoming
                  ? 'Choose the next return.'
                  : sums.paid.days > 0 && toWallet && !into.walletId
                    ? 'Choose the wallet the past payments went into.'
                    : choices.some((c) => c.state === 'paid' && c.amount <= 0)
                      ? 'Type the amount of each payment that came in.'
                      : null;

  const back = past ? total + sums.paid.amount : 0;
  const perMonth = value * A_MONTH[every];
  const wait = n > back && perMonth > 0 ? Math.ceil((n - back) / perMonth) : 0;
  const by = wait > 0 && wait < 600 ? monthWord(addMonths(monthKeyOf(now), wait), true) : null;

  const save = async () => {
    setTried(true);
    if (problem || !upcoming) return;
    const begins = past ? toDate(first) : upcoming;
    const paid = choices.filter((c) => c.state === 'paid');
    const { ok, value: made } = await run((uid, ctx) =>
      turnIntoInvestment(
        uid,
        income,
        {
          draft: {
            name,
            runBy,
            notes: '',
            amount: n,
            startDate: toDate(day),
            walletId: from === 'wallet' ? walletId : null,
            endDate: null,
            capitalBackOn: null,
            already: from === 'before' ? { returned: 0 } : null,
            plan: { mode: 'fixed', value, every, first: begins, from: begins, walletId: income.walletId },
            missed: choices.filter((c) => c.state === 'missed').map((c) => c.key),
            settled: [...(matched?.covered ?? []).map((due) => ({ due, amount: 0 })), ...(toWallet ? [] : paid.map((c) => ({ due: c.key, amount: c.amount })))],
          },
          countPast: past && total > 0,
          answers: matched?.answers,
          add: toWallet ? paid.map((c) => ({ due: c.key, amount: c.amount, date: c.date, walletId: into.walletId! })) : [],
          from: monthKeyOf(upcoming),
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
        <div className={formStyles.pair}>
          <TextField label="Each return" inputMode="numeric" suffix="FCFA" value={each ? amount(value) : ''} onChange={(e) => setEach(e.target.value.replace(/\D/g, ''))} />
          <Select showLabel label="Every" value={every} options={EVERY_OPTIONS} onChange={setEvery} />
          {!past && <DateField label="Next return" value={next} onChange={setNext} />}
        </div>
        <Optional
          title="Bring in past payments"
          note={total > 0 && oldest ? `${receipts.length} recorded since ${shortDay(oldest)} ${oldest.getFullYear()}, ${amount(total)} in all` : 'From the first one until today'}
          on={past}
          onChange={setPast}
        >
          <DateField label="First payment was due" value={first} onChange={setFirst} />
          <PastReturns
            choices={choices}
            recorded={{ days: receipts.length, amount: total }}
            all={all}
            onAll={(s) => {
              setAll(s);
              setOwn({});
            }}
            onOne={(key, s) => setOwn((o) => ({ ...o, [key]: s }))}
            onAmount={(key, a) => setTyped((o) => ({ ...o, [key]: a }))}
            into={into}
            onInto={setInto}
            wallets={wallets}
          />
          {upcoming && <p className={formStyles.note}>The next one is expected on {shortDay(upcoming)}.</p>}
        </Optional>
        {n > 0 && (
          <Note>
            {back > 0 ? `${amount(Math.min(back, n))} of ${amount(n)} is already back. ` : ''}
            {by ? `At ${amount(value)} each time, the rest is back by about ${by}. ` : back >= n ? 'All of it is back, so every return from here is profit. ' : ''}
            What it pays for stays the same.
          </Note>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Turn into investment
        </Actions>
      </div>
    </Dialog>
  );
}
