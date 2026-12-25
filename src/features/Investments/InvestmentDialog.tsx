'use client';

import { useState } from 'react';
import {
  Actions,
  addInvestment,
  amount,
  AmountBox,
  AmountField,
  amountOfEntry,
  dayKeyOf,
  editInvestment,
  EVERY_OPTIONS,
  fcfa,
  firstPutIn,
  firstReturnAfter,
  formStyles as styles,
  Note,
  Optional,
  planWords,
  toDate,
  trackedFrom,
  useWalletWriter,
  WalletField,
  type Done,
  type Every,
  type InvestmentDraft,
  type InvestmentSource,
} from '@/src/entities/Money';
import { DateField, Dialog, PressButton, Segmented, Select, TextField } from '@/src/shared/ui';

type Props = {
  onClose: () => void;
  now: Date;
  wallets: { id: string; name: string; balance: number; frozen: boolean }[];
  /** Changing this one; absent for a new investment. */
  investment?: InvestmentSource;
  onDone: Done;
  onDelete?: () => void;
};

/** New investment and Edit investment: what went in, who runs it, and what it should pay back. */
export function InvestmentDialog({ onClose, now, wallets, investment: s, onDone, onDelete }: Props) {
  const money = s && !s.opening ? firstPutIn(s) : null;
  const [already, setAlready] = useState(Boolean(s?.opening));
  const [nothing, setNothing] = useState(false);
  const [text, setText] = useState(s ? String(s.opening?.putIn ?? money?.amount ?? '') : '');
  const [back, setBack] = useState(s?.opening?.returned ? String(s.opening.returned) : '');
  const [name, setName] = useState(s?.name ?? '');
  const [runBy, setRunBy] = useState(s?.runBy ?? '');
  const [day, setDay] = useState(dayKeyOf(s?.startDate ?? now));
  const [walletId, setWalletId] = useState<string | null>(s ? (s.opening?.walletId ?? money?.walletId ?? null) : null);
  const [ends, setEnds] = useState(s?.endDate ? dayKeyOf(s.endDate) : '');
  const [notes, setNotes] = useState(s?.notes ?? '');
  const p = s?.plan ?? null;
  const [planned, setPlanned] = useState(s ? Boolean(p) : true);
  const [value, setValue] = useState(p ? String(p.value) : '');
  const [every, setEvery] = useState<Every>(p?.every ?? 'month');
  const [mode, setMode] = useState<'fixed' | 'percent'>(p?.mode ?? 'fixed');
  const [into, setInto] = useState<string | null>(p?.walletId ?? null);
  // Follows the start date and the rhythm until a day is chosen.
  const [chosenFirst, setFirst] = useState<string | null>(p ? dayKeyOf(p.first) : null);
  const [capital, setCapital] = useState(s?.capitalBackOn ? dayKeyOf(s.capitalBackOn) : '');
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();

  const n = amountOfEntry(text);
  const start = toDate(day);
  const first = chosenFirst ?? dayKeyOf(firstReturnAfter(already ? now : start, every));
  const each = mode === 'percent' ? Number(value.replace(',', '.')) : amountOfEntry(value);
  const paidInto = into ?? walletId;
  const rhythm = { mode, value: each, every, first: toDate(first) };
  const plan = planned && each > 0 ? { ...rhythm, from: trackedFrom(p, rhythm, { date: start, already }, now), walletId: paidInto } : null;
  const added = s ? s.entries.filter((e) => e !== money && (e.part === 'put_in' || e.part === 'reinvested')).reduce((t, e) => t + e.amount, 0) : 0;
  const returned = already ? amountOfEntry(back) : 0;
  const wallet = wallets.find((w) => w.id === walletId);
  // What it already took out of this wallet can stay.
  const extra = money && money.walletId === walletId ? n - money.amount : n;
  const endDate = ends ? toDate(ends) : null;
  const capitalBackOn = capital ? toDate(capital) : null;
  const words = plan && n > 0 ? planWords({ putIn: n + added, returned: returned + (s ? s.entries.filter((e) => e.part === 'return').reduce((t, e) => t + e.amount, 0) : 0), plan: rhythm, endDate, capitalBackOn }) : '';

  const problem =
    n <= 0 && !(s && !money && !already) && !nothing
      ? 'Type the amount you put in.'
      : !name.trim()
        ? 'Give it a name.'
        : start > now
          ? 'The start date is still to come.'
          : !already && !walletId && (!s || money)
            ? 'Choose the wallet it was paid from.'
            : !already && wallet && extra > wallet.balance + 0.5
              ? `${wallet.name} has only ${fcfa(wallet.balance)}.`
              : endDate && endDate < start
                ? '"Ends on" is before it started.'
                : capitalBackOn && capitalBackOn < start
                  ? '"Capital comes back on" is before it started.'
                  : planned && !(each > 0)
                    ? `Type the ${mode === 'percent' ? 'rate' : 'amount'} of each return, or turn expected returns off.`
                    : planned && toDate(first) < start
                      ? 'The first return is before "Started on". Move "Started on" back to that day or earlier.'
                      : planned && !paidInto
                        ? 'Choose the wallet returns are paid into.'
                        : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const draft: InvestmentDraft = { name, runBy, notes, amount: nothing ? 0 : n, startDate: start, walletId: nothing ? null : walletId, endDate, capitalBackOn, already: already ? { returned } : null, plan };
    const { ok } = await run<unknown>((uid, ctx) => (s ? editInvestment(uid, s, draft, ctx) : addInvestment(uid, draft, ctx)));
    if (!ok) return;
    onDone(s ? 'Changes saved' : `${name.trim()} added`);
    onClose();
  };
  const open = wallets.filter((w) => !w.frozen || w.id === walletId || w.id === into);

  return (
    <Dialog open onClose={onClose} title={s ? 'Edit investment' : 'New investment'} phone="page">
      <div className={styles.body}>
        {!s && (
          <div>
            <Segmented
              label="Where the money put in comes from"
              value={nothing ? 'none' : already ? 'already' : 'now'}
              onChange={(v) => {
                setNothing(v === 'none');
                setAlready(v !== 'now');
              }}
              options={[
                { value: 'now', label: 'A wallet, now' },
                { value: 'already', label: 'Before Dredda' },
                { value: 'none', label: 'Nothing put in' },
              ]}
            />
            {/* Every investment is tied to the expense that paid for it, unless the money went in before Dredda or there is none (James, 25 December 2026). */}
            <p className={styles.note}>
              {nothing
                ? 'An investment with no money put in, such as a share you were given. You can add money later.'
                : already
                  ? 'The money went in before you started here. Your balances do not change.'
                  : 'Dredda records the money leaving your wallet as an expense. Already recorded it? Open it in Transactions and choose Turn into an investment.'}
            </p>
          </div>
        )}
        {!nothing && <AmountBox label="Amount put in" value={text} onChange={setText} note={added > 0.5 ? `${amount(added)} more was added later` : undefined} />}
        <div className={styles.pair}>
          <TextField label="Name" value={name} autoComplete="off" placeholder="Motorbike taxi" onChange={(e) => setName(e.target.value)} />
          <TextField label="Run by" value={runBy} autoComplete="off" placeholder="Their name" onChange={(e) => setRunBy(e.target.value)} />
          <DateField label="Started on" value={day} onChange={setDay} />
          {!nothing && <WalletField label="Paid from" value={walletId} onChange={setWalletId} wallets={open} none={already ? 'No wallet' : undefined} />}
          <DateField label="Ends on" value={ends} onChange={setEnds} placeholder="Optional" clearable />
          <TextField label="Notes" value={notes} autoComplete="off" placeholder="Optional" onChange={(e) => setNotes(e.target.value)} />
          {already && <AmountField label="Returns so far" value={back} onChange={setBack} />}
        </div>

        <Optional title="Expected returns" note="Dredda checks each return against this, so you see when one is late" on={planned} onChange={setPlanned}>
          <div className={styles.pair}>
            {mode === 'percent' ? (
              <TextField label="Rate" inputMode="decimal" autoComplete="off" placeholder="0" suffix="%" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ''))} />
            ) : (
              <AmountField label="Amount" value={value} onChange={setValue} />
            )}
            <Select showLabel label="Every" value={every} options={EVERY_OPTIONS} onChange={setEvery} />
          </div>
          <div>
            <Segmented
              label="Counted as"
              value={mode}
              onChange={(m) => {
                setMode(m);
                setValue('');
              }}
              options={[
                { value: 'percent', label: '% of what you put in' },
                { value: 'fixed', label: 'Fixed amount' },
              ]}
            />
          </div>
          <div>
            <WalletField label="Paid into" value={paidInto} onChange={setInto} wallets={open} />
            <p className={styles.note}>Returns land here. You can reinvest them later.</p>
          </div>
          <DateField label={s?.entries.some((e) => e.part === 'return') ? 'Counted from' : 'First return'} value={first} onChange={setFirst} />
        </Optional>
        <DateField label="Capital comes back on" value={capital} onChange={setCapital} placeholder="Optional" clearable />
        {words && <Note>{words}</Note>}

        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {s ? 'Save changes' : 'Save investment'}
        </Actions>
        {s && onDelete && (
          <PressButton className={styles.link} onClick={onDelete}>
            Delete investment
          </PressButton>
        )}
      </div>
    </Dialog>
  );
}
