'use client';

import { useState } from 'react';
import Link from 'next/link';
import { amount, type IncomeReceipt } from '@/src/entities/Money';
import { DateTile } from '@/src/widgets/MoneyRecord';
import { PressButton } from '@/src/shared/ui';
import styles from './IncomeOverview.module.css';

const FIRST = 4;
const MORE = 12;

/** Every time this income came in, newest first, each opening its entry. Always on the income's page. */
export function MoneyIn({ receipts, now, walletName }: { receipts: IncomeReceipt[]; now: Date; walletName: (id: string | null) => string }) {
  const [shown, setShown] = useState(FIRST);
  const total = receipts.reduce((s, r) => s + r.amount, 0);
  const left = receipts.length - shown;
  const year = (d: Date) => (d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`);
  const row = (r: IncomeReceipt) => (
    <>
      <DateTile date={r.date} month />
      <span className={styles.sourceText}>
        <span className={styles.strong}>{r.name}</span>
        <span className={styles.muted}>
          {r.date.toLocaleString('en-GB', { weekday: 'long' })}
          {year(r.date)}, {r.walletId ? walletName(r.walletId) : 'already in your wallets'}
        </span>
      </span>
      <span className={styles.strong}>+{amount(r.amount)}</span>
    </>
  );
  return (
    <section aria-labelledby="money-in">
      <div className={styles.partHead}>
        <div>
          <h2 id="money-in" className={styles.h2}>
            Transaction history
          </h2>
          <p className={styles.muted}>{receipts.length ? `${amount(total)} came in, in ${receipts.length} ${receipts.length === 1 ? 'payment' : 'payments'}` : 'Nothing has come in yet. Each payment shows here once you record it.'}</p>
        </div>
      </div>
      <ul>
        {receipts.slice(0, shown).map((r) => (
          <li key={r.id} className={styles.receiptRow}>
            {r.walletId ? (
              <Link href={`/transactions/${encodeURIComponent(r.id)}`} className={styles.receipt}>
                {row(r)}
              </Link>
            ) : (
              <span className={styles.receipt}>{row(r)}</span>
            )}
          </li>
        ))}
      </ul>
      {receipts.length > FIRST && (
        <PressButton className={styles.link} onClick={() => setShown((n) => (left > 0 ? n + MORE : FIRST))}>
          {left > 0 ? `Show ${Math.min(left, MORE)} more` : 'Show fewer'}
        </PressButton>
      )}
    </section>
  );
}
