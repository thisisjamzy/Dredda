'use client';

import { useMemo, useState } from 'react';
import { monthKeyOf, type ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { Actions, amount, AmountBox, amountOfEntry, dayKeyOf, fitPlan, forecastArrived, formStyles, monthWord, Note, planChanges, shareOf, shortDay, toDate, typedAmount, useWalletWriter, WalletField, type Done } from '@/src/entities/Money';
import { DateField, Dialog, Segmented } from '@/src/shared/ui';
import { LeftBox } from './UsesEditor';
import styles from './IncomePlan.module.css';

/** Money that was planned before it came. */
export interface Forecast {
  /** Its key in the plan: `debt:<id>`, or its own id. */
  id: string;
  debtId: string | null;
  name: string;
  amount: number;
  date: Date;
  walletId: string | null;
  repayments: { date: Date; amount: number }[];
}

type Props = { onClose: () => void; now: Date; forecast: Forecast; /** What it pays for, in its month. */ uses: ItemMonth[]; wallets: { id: string; name: string; frozen: boolean }[]; onDone: Done };

/** It arrived (design page Income): exactly as planned, or a different amount with the plan fitted to it. */
export function ArrivedDialog({ onClose, now, forecast: f, uses, wallets, onDone }: Props) {
  const [way, setWay] = useState<'same' | 'other'>('same');
  const [text, setText] = useState('');
  const [day, setDay] = useState(dayKeyOf(now));
  const [walletId, setWalletId] = useState<string | null>(f.walletId);
  const [typed, setTyped] = useState<ReadonlyMap<string, string>>(new Map());
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = way === 'same' ? f.amount : amountOfEntry(text);
  const gap = f.amount - n;
  const planned = useMemo(() => uses.map((item) => ({ itemId: item.itemId, amount: shareOf(item, f.id), due: item.dueDates[0] ?? item.due })), [uses, f.id]);
  const fitted = useMemo(() => fitPlan(planned, n), [planned, n]);
  const shareNow = (id: string) => (typed.has(id) ? amountOfEntry(typed.get(id)!) : (fitted.get(id) ?? 0));
  const total = planned.reduce((s, u) => s + shareNow(u.itemId), 0);
  // The plan only has to change when it no longer fits.
  const fitting = way === 'other' && n > 0 && planned.reduce((s, u) => s + u.amount, 0) > n + 0.5;
  const date = toDate(day);
  const problem = n <= 0 ? 'Type the amount that arrived.' : date > now ? 'The date is still to come.' : !walletId ? 'Choose the wallet it went into.' : fitting && total > n + 0.5 ? `The plan uses ${amount(total - n)} more than arrived.` : null;
  const word = monthWord(monthKeyOf(date));
  const short = [...new Set(uses.filter((u) => fitting && shareNow(u.itemId) < shareOf(u, f.id) - 0.5).map((u) => u.bucketName))];
  const missing = planned.reduce((s, u) => s + Math.max(0, u.amount - shareNow(u.itemId)), 0);

  const save = async () => {
    setTried(true);
    if (problem) return;
    const changes = fitting ? planChanges(uses, f.id, new Map(planned.map((u) => [u.itemId, shareNow(u.itemId)]))) : [];
    const { ok } = await run((uid, ctx) => forecastArrived(uid, { debtId: f.debtId, id: f.id, name: f.name, expectedOn: f.date, repayments: f.repayments }, { amount: n, date, walletId: walletId! }, { items: uses, changes }, ctx));
    if (!ok) return;
    onDone(f.debtId ? `${amount(n)} is in, and ${f.name} is now one of your debts` : `${f.name} is in`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="It arrived" phone="page">
      <div className={formStyles.body}>
        <p className={formStyles.lead}>{f.name}</p>
        <Segmented
          quiet
          label="How much arrived"
          value={way}
          onChange={setWay}
          options={[
            { value: 'same', label: 'As planned' },
            { value: 'other', label: 'A different amount' },
          ]}
        />
        {way === 'other' ? <AmountBox label="Amount that arrived" value={text} onChange={setText} /> : <LeftBox label="Amount that arrived" note={`Planned for ${shortDay(f.date)}`} left={f.amount} />}
        <div className={formStyles.pair}>
          <DateField label="Arrived on" value={day} onChange={setDay} />
          <WalletField label="Into" value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} />
        </div>
        {way === 'other' && n > 0 && Math.abs(gap) > 0.5 && <LeftBox label={gap > 0 ? 'Less than planned' : 'More than planned'} note={`${amount(f.amount)} planned`} left={Math.abs(gap)} />}
        {fitting && (
          <section className={styles.uses} aria-labelledby="fit-plan">
            <h3 id="fit-plan" className={styles.h3}>
              Fit the plan to {amount(n)}
            </h3>
            <ul>
              {uses.map((u) => {
                const was = shareOf(u, f.id);
                const value = shareNow(u.itemId);
                const shown = typed.get(u.itemId) ?? String(value);
                return (
                  <li key={u.itemId} className={styles.use}>
                    <span className={styles.useText}>
                      <span className={styles.strong}>{u.name}</span>
                      <span className={styles.muted}>{value < was - 0.5 ? `${amount(was - value)} short` : value > was + 0.5 ? `${amount(value - was)} more` : 'As planned'}</span>
                    </span>
                    <input className={styles.useAmount} inputMode="numeric" autoComplete="off" placeholder="0" aria-label={`Amount for ${u.name}`} value={shown ? amount(amountOfEntry(shown)) : ''} onChange={(e) => setTyped((t) => new Map(t).set(u.itemId, typedAmount(e.target.value)))} />
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {n > 0 && (
          <Note>
            {word} gets {amount(n)}
            {f.debtId ? `, and the debt is saved as ${amount(n)}` : ''}.{fitting && missing > 0.5 && ` The ${amount(missing)} still short shows on ${short.join(' and ')}.`}
            {!fitting && gap < -0.5 && ` The extra ${amount(-gap)} goes to Not planned yet.`}
          </Note>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {n > 0 ? `Record ${amount(n)}` : 'Record it'}
        </Actions>
      </div>
    </Dialog>
  );
}
