'use client';

import { useState } from 'react';
import { Actions, amount, amountOn, AmountBox, amountOfEntry, coverChoices, dayKeyOf, daysOf, fcfa, formStyles as styles, paymentsIn, putInPreview, putMoreIn, Sums, toDate, useHeldReturns, useWalletWriter, WalletField, type Done, type InvestmentView } from '@/src/entities/Money';
import { DateField, Dialog, RadioCards, Select, TextField } from '@/src/shared/ui';

type Wallets = { id: string; name: string; balance: number; frozen: boolean }[];

type Props = {
  onClose: () => void;
  now: Date;
  wallets: Wallets;
  onDone: Done;
};

const dayProblem = (day: string, v: InvestmentView, now: Date) => (toDate(day) > now ? 'The date is still to come.' : day < dayKeyOf(v.source.startDate) ? 'That is before the investment began.' : null);

/** Reinvest returns: returns sitting in a wallet go back into their
 *  investment. Opened from one (`investments` holds just it) or from a
 *  wallet (every investment with returns in it). */
export function ReinvestDialog({ onClose, now, wallets, onDone, investments, walletId: start }: Props & { investments: InvestmentView[]; walletId: string }) {
  const [id, setId] = useState(investments[0].id);
  const v = investments.find((x) => x.id === id) ?? investments[0];
  const [walletId, setWalletId] = useState(start);
  const { held, loading } = useHeldReturns(walletId);
  const there = held.get(v.id) ?? 0;
  const [text, setText] = useState('');
  const [day, setDay] = useState(dayKeyOf(now));
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const wallet = wallets.find((w) => w.id === walletId);
  const n = amountOfEntry(text);
  const after = putInPreview(v, n);
  // Only where its returns have landed.
  const landed = new Set([walletId, ...v.source.entries.filter((e) => e.part === 'return').map((e) => e.walletId)]);
  const problem =
    loading
      ? 'Still reading the wallet. Try again in a moment.'
      : there <= 0.5
        ? `${wallet?.name ?? 'This wallet'} holds no returns from ${v.name}. Use Add more money instead.`
        : n <= 0
          ? 'Type the amount to put back in.'
          : n > there + 0.5
            ? `${wallet?.name ?? 'The wallet'} holds only ${fcfa(there)} in returns from ${v.name}.`
            : dayProblem(day, v, now);

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok, value } = await run((uid, ctx) => putMoreIn(uid, v, 'reinvested', { amount: n, date: toDate(day), walletId, note }, ctx));
    if (!ok) return;
    onDone(`${amount(n)} put back into ${v.name}`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Reinvest returns" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>Into {v.name}</p>
        <AmountBox value={text} onChange={setText} note={loading ? 'Reading the wallet...' : there > 0.5 ? `${wallet?.name} holds ${amount(there)} in returns from ${v.name}. Choose how much goes back in.` : `${wallet?.name} holds no returns from ${v.name}`} />
        {investments.length > 1 && <Select showLabel label="Investment" value={id} options={investments.map((x) => ({ value: x.id, label: x.name }))} onChange={setId} />}
        <div className={styles.pair}>
          <DateField label="Date" value={day} onChange={setDay} />
          <WalletField label="From" value={walletId} onChange={(w) => w && setWalletId(w)} wallets={wallets.filter((w) => !w.frozen && landed.has(w.id))} />
        </div>
        {n > 0 && n <= there + 0.5 && (
          <div>
            <p className={styles.label}>What this does</p>
            <Sums
              lines={[
                ['Put in after this', after.putIn],
                [`Returns left in ${wallet?.name ?? 'the wallet'}`, Math.max(0, there - n)],
                ['Still to recover', after.left],
              ]}
            />
          </div>
        )}
        <TextField label="Notes" value={note} autoComplete="off" placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {n > 0 ? `Reinvest ${amount(n)}` : 'Reinvest'}
        </Actions>
      </div>
    </Dialog>
  );
}

/** Add more money: fresh money from a wallet. */
export function AddMoneyDialog({ onClose, now, wallets, onDone, investment: v }: Props & { investment: InvestmentView }) {
  const [text, setText] = useState('');
  const [day, setDay] = useState(dayKeyOf(now));
  const [walletId, setWalletId] = useState<string | null>(v.source.putPlan?.walletId ?? null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const wallet = wallets.find((w) => w.id === walletId);
  const n = amountOfEntry(text);
  const after = putInPreview(v, n);
  // On a schedule, one payment can pay for several due days (design: Record a payment, several days).
  const days = v.source.putPlan ? daysOf(v.source, 'put', now) : null;
  const each = days ? amountOn(days.schedule.amounts, day) : 0;
  const several = days ? paymentsIn(n, each) : 0;
  const choices = days && several ? coverChoices(days, day, n) : [];
  const [pick, setPick] = useState<string | null>(null);
  const chosen = choices.find((c) => c.id === pick) ?? choices[0] ?? null;
  const problem = n <= 0 ? 'Type the amount.' : !wallet ? 'Choose the wallet it is paid from.' : n > wallet.balance + 0.5 ? `${wallet.name} has only ${fcfa(wallet.balance)}.` : dayProblem(day, v, now);

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok, value } = await run((uid, ctx) => putMoreIn(uid, v.source, 'put_in', { amount: n, date: toDate(day), walletId: walletId!, note }, ctx, chosen?.days));
    if (!ok) return;
    onDone(`${amount(n)} added to ${v.name}`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Add more money" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>Into {v.name}</p>
        <AmountBox value={text} onChange={setText} />
        <div className={styles.pair}>
          <DateField label="Date" value={day} onChange={setDay} />
          <WalletField label="Paid from" value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} />
        </div>
        {chosen && (
          <>
            <p className={styles.info}>
              {amount(n)} is {several} payments of {amount(each)}.
            </p>
            <RadioCards label="Which days does it pay for?" value={chosen.id} options={choices.map((c) => ({ value: c.id, title: c.title, note: c.note }))} onChange={setPick} />
          </>
        )}
        {n > 0 && (
          <div>
            <p className={styles.label}>What this does</p>
            <Sums
              lines={[
                ['Put in after this', after.putIn],
                ['Still to recover', after.left],
              ]}
            />
          </div>
        )}
        <TextField label="Notes" value={note} autoComplete="off" placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {n > 0 ? `Add ${amount(n)}` : 'Add money'}
        </Actions>
      </div>
    </Dialog>
  );
}
