'use client';

import { amount, shortDay, type PaymentMatch } from '@/src/entities/Money';
import { PressButton } from '@/src/shared/ui';
import styles from './LinkPayments.module.css';

/** Under a planned item that looks unpaid: the recorded payment that fits it, or a way to find one. */
export function LinkHint({ match, busy, onLink, onFind }: { match: PaymentMatch | null; busy: boolean; onLink: (m: PaymentMatch) => void; onFind: () => void }) {
  if (!match)
    return (
      <div className={styles.plain}>
        <PressButton className={styles.quiet} onClick={onFind}>
          Already paid? Link the payment
        </PressButton>
      </div>
    );
  return (
    <div className={styles.hint}>
      <p>
        <span className={styles.strong}>{match.name}</span>, {amount(match.amount)} on {shortDay(match.date)}, looks like this payment.
        <span className={styles.muted}> {match.why}.</span>
      </p>
      <div className={styles.actions}>
        <PressButton className={styles.link} disabled={busy} onClick={() => onLink(match)}>
          Link to this plan
        </PressButton>
        <PressButton className={styles.link} onClick={onFind}>
          Choose another
        </PressButton>
      </div>
    </div>
  );
}
