'use client';

import { amount, shortDay, type PaymentMatch } from '@/src/entities/Money';
import { PressButton } from '@/src/shared/ui';
import styles from './LinkPayments.module.css';

/** The same on one line, in a list: the item's own page has the other choices. */
export function LinkLine({ match, busy, onLink }: { match: PaymentMatch; busy: boolean; onLink: (m: PaymentMatch) => void }) {
  return (
    <div className={styles.line}>
      <p>
        {match.name}, {amount(match.amount)} on {shortDay(match.date)}, looks like this payment.
      </p>
      <PressButton className={styles.link} disabled={busy} aria-label={`Link ${match.name} to this item`} onClick={() => onLink(match)}>
        Link it
      </PressButton>
    </div>
  );
}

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
