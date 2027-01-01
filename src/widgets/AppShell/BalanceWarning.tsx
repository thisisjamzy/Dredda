'use client';

// A wallet whose balance is not what its entries add up to (ledger kit
// 4.8). It should never happen, so it is said plainly and nothing is
// corrected in silence.

import Link from 'next/link';
import { useLedgerData } from '@/src/core/ledger/client';
import styles from './AppShell.module.css';

export function BalanceWarning() {
  const l = useLedgerData();
  if (l.status !== 'ready' || !l.wrong.length) return null;
  const names = l.wrong.map((w) => l.book.wallet.get(w.walletId)?.name ?? 'A wallet');
  return (
    <p className={styles.wrong} role="alert">
      {names.join(', ')}: the balance shown is not what {names.length === 1 ? 'its' : 'their'} entries add up to. Count {names.length === 1 ? 'it' : 'them'} in{' '}
      <Link href="/settings/reconcile">Check your balances</Link>, and tell support if this stays.
    </p>
  );
}
