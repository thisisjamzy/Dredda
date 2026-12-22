'use client';

import { useState } from 'react';
import Link from 'next/link';
import { amount, type IncomeReceipt } from '@/src/entities/Money';
import { DateTile } from '@/src/widgets/MoneyRecord';
import { PressButton } from '@/src/shared/ui';
import styles from './IncomeOverview.module.css';

const FIRST = 8;
const MORE = 12;

/** Every payment one income brought in, newest first. */
export function MoneyIn({ receipts, walletName, onBack }: { receipts: IncomeReceipt[]; walletName: (id: string | null) => string; onBack: () => void }) {
  const [shown, setShown] = useState(FIRST);
  const total = receipts.reduce((s, r) => s + r.amount, 0);
  const left = receipts.length - shown;
  return (
    <section aria-labelledby="money-in">
      <div className={styles.partHead}>
        <div>
          <h2 id="money-in" className={styles.h2}>
            Money that came in
          </h2>
          <p className={styles.muted}>
            {amount(total)} in {receipts.length} {receipts.length === 1 ? 'payment' : 'payments'}
          </p>
        </div>
        <PressButton className={styles.link} onClick={onBack}>
          Month by month
        </PressButton>
      </div>
      <ul>
        {receipts.slice(0, shown).map((r) => (
          <li key={r.id}>
            <Link href={`/transactions/${encodeURIComponent(r.id)}`} className={styles.receipt}>
              <DateTile date={r.date} month />
              <span className={styles.sourceText}>
                <span className={styles.strong}>{r.name}</span>
                <span className={styles.muted}>{walletName(r.walletId)}</span>
              </span>
              <span className={styles.strong}>+{amount(r.amount)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {left > 0 && (
        <PressButton className={styles.link} onClick={() => setShown((n) => n + MORE)}>
          Show {Math.min(left, MORE)} more
        </PressButton>
      )}
    </section>
  );
}
