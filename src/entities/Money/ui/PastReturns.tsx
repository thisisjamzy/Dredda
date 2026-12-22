'use client';

import { useState } from 'react';
import { PressButton, Segmented, Select } from '@/src/shared/ui';
import { amount, shortDay } from '../model/format';
import { pastTotals, type PastChoice, type PastDay, type PastState } from '../model/pastReturns';
import { WalletField } from './MoneyFields';
import styles from './PastReturns.module.css';

const STATES: { value: PastState; label: string }[] = [
  { value: 'owed', label: 'Still owed to you' },
  { value: 'paid', label: 'It came in' },
  { value: 'missed', label: 'Missed, not coming' },
];
const FIRST = 6;
const MORE = 30;
const days = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;

export type PaidInto = { where: 'before' | 'wallet'; walletId: string | null };

type Props = {
  /** The days with nothing recorded, and what each one is. */
  choices: (PastDay & PastChoice)[];
  /** What is already recorded, when the form knows. */
  recorded?: { days: number; amount: number };
  all: PastState;
  onAll: (state: PastState) => void;
  onOne: (key: string, state: PastState) => void;
  onAmount: (key: string, amount: number) => void;
  into: PaidInto;
  onInto: (into: PaidInto) => void;
  wallets: { id: string; name: string; frozen: boolean }[];
};

/** Past payments an investment should have made and nobody recorded: say it for all of them, then change the ones that differ. */
export function PastReturns({ choices, recorded, all, onAll, onOne, onAmount, into, onInto, wallets }: Props) {
  const [shown, setShown] = useState(0);
  const t = pastTotals(choices);
  const sums: [string, { days: number; amount: number }][] = [
    ...(recorded ? ([['Already recorded', recorded]] as [string, { days: number; amount: number }][]) : []),
    ['Came in, not recorded', t.paid],
    ['Still owed to you', t.owed],
    ['Missed', t.missed],
  ];
  const newest = [...choices].reverse();
  return (
    <div className={styles.box}>
      <dl className={styles.sums}>
        {sums
          .filter(([, v]) => v.days > 0)
          .map(([label, v]) => (
            <div key={label}>
              <dt>
                {label}, {days(v.days)}
              </dt>
              <dd>{amount(v.amount)}</dd>
            </div>
          ))}
      </dl>
      {choices.length > 0 && (
        <>
          <Select showLabel label={`The ${days(choices.length)} with nothing recorded`} value={all} options={STATES} onChange={onAll} />
          {shown === 0 ? (
            <PressButton className={styles.link} onClick={() => setShown(FIRST)}>
              Change them day by day
            </PressButton>
          ) : (
            <div>
              <ul>
                {newest.slice(0, shown).map((c) => (
                  <li key={c.key} className={styles.day}>
                    <span className={styles.date}>
                      {shortDay(c.date)} {c.date.getFullYear()}
                    </span>
                    <span className={styles.controls}>
                      {c.state === 'paid' && (
                        <input className={styles.amount} inputMode="numeric" aria-label={`Amount on ${shortDay(c.date)}`} value={c.amount ? amount(c.amount) : ''} onChange={(e) => onAmount(c.key, Number(e.target.value.replace(/\D/g, '')))} />
                      )}
                      <Select size="sm" label={`${shortDay(c.date)}`} value={c.state} options={STATES} onChange={(s) => onOne(c.key, s)} />
                    </span>
                  </li>
                ))}
              </ul>
              {newest.length > shown && (
                <PressButton className={styles.link} onClick={() => setShown((n) => n + MORE)}>
                  Show {Math.min(MORE, newest.length - shown)} more
                </PressButton>
              )}
            </div>
          )}
          {t.paid.days > 0 && (
            <>
              <Segmented
                label="The money that came in"
                value={into.where}
                onChange={(where) => onInto({ ...into, where })}
                options={[
                  { value: 'before', label: 'In my wallets already' },
                  { value: 'wallet', label: 'Add to a wallet' },
                ]}
              />
              {into.where === 'wallet' && <WalletField label="Wallet" value={into.walletId} onChange={(walletId) => onInto({ ...into, walletId })} wallets={wallets.filter((w) => !w.frozen)} />}
            </>
          )}
        </>
      )}
    </div>
  );
}
