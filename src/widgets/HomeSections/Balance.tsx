'use client';

import Link from 'next/link';
import { CalendarDays, CircleAlert, Eye, EyeOff, Lock } from 'lucide-react';
import { Amount, useHiddenAmounts, type Balance as BalanceFigures, type Bills } from '@/src/entities/Money';
import { PressButton } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

type Props = { balance: BalanceFigures; bills: Bills; unaccounted: number; monthName: string };

function HideButton({ className }: { className?: string }) {
  const [hidden, setHidden] = useHiddenAmounts();
  return (
    <PressButton className={`${styles.iconButton} ${className ?? ''}`} aria-pressed={hidden} aria-label={hidden ? 'Show amounts' : 'Hide amounts'} onClick={() => setHidden(!hidden)}>
      {hidden ? <Eye size={20} aria-hidden /> : <EyeOff size={20} aria-hidden />}
    </PressButton>
  );
}

/** Account balance. Phone: a red card with three figures beside it.
 *  Tablet and web: the total, a bar split into spendable and savings, and
 *  the three figures as a list. */
export function Balance({ balance, bills, unaccounted, monthName }: Props) {
  const walletsText = `Across ${balance.walletCount} ${balance.walletCount === 1 ? 'wallet' : 'wallets'}`;
  const billsText = bills.count === 0 ? `Nothing left to pay in ${monthName}` : `${bills.count} ${bills.count === 1 ? 'payment' : 'payments'} left in ${monthName}`;
  const spendShare = balance.total > 0 ? (balance.spendable / balance.total) * 100 : 50;

  return (
    <section aria-labelledby="balance-title" className={styles.balance}>
      {/* Phone */}
      <div className={styles.balancePhone}>
        <div className={styles.balanceCard}>
          <div className={styles.balanceCardTop}>
            <h2 id="balance-title" className={styles.balanceCardLabel}>
              Account balance
            </h2>
            <HideButton className={styles.onRed} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/login/pattern-white.svg" alt="" className={styles.balancePattern} />
          <div>
            <p className={styles.balanceCardAmount}>
              <Amount value={balance.total} currency />
            </p>
            <p className={styles.balanceCardNote}>{walletsText}</p>
          </div>
        </div>
        <dl className={styles.sideFigures}>
          <div>
            <dt>Spendable</dt>
            <dd>
              <Amount value={balance.spendable} />
            </dd>
          </div>
          <div>
            <dt>
              Savings <Lock size={14} aria-label="Locked away" className={styles.red} />
            </dt>
            <dd>
              <Amount value={balance.savings} />
            </dd>
          </div>
          <div>
            <dt>
              <Link href="/payments/ready" className={styles.figureLink}>
                Bills due
              </Link>
            </dt>
            <dd>
              <Amount value={bills.total} />
            </dd>
          </div>
        </dl>
      </div>

      {/* Tablet and web */}
      <div className={styles.balanceWide}>
        <div className={styles.sectionHead}>
          <h2 className={styles.h2}>Account balance</h2>
          <HideButton />
        </div>
        <p className={styles.bigAmount}>
          <Amount value={balance.total} currency />
        </p>
        <p className={styles.muted}>{walletsText}</p>
        <svg className={styles.split} viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden>
          <rect x="0" y="0" width={Math.max(spendShare - 1, 1)} height="8" className={styles.splitSpend} />
          <rect x={Math.min(spendShare + 1, 99)} y="0" width={Math.max(99 - spendShare, 1)} height="8" className={styles.splitSave} />
        </svg>
        <ul className={styles.figureList}>
          <li>
            <span className={`${styles.key} ${styles.keySpend}`} />
            <span>
              <span className={styles.figureName}>Spendable</span>
              <span className={styles.figureNote}>Ready to use</span>
            </span>
            <Amount value={balance.spendable} className={styles.figureValue} />
          </li>
          <li>
            <span className={`${styles.key} ${styles.keySave}`} />
            <span>
              <span className={styles.figureName}>Savings</span>
              <span className={styles.figureNote}>Locked away</span>
            </span>
            <Amount value={balance.savings} className={styles.figureValue} />
          </li>
          <li>
            <CalendarDays size={16} aria-hidden className={styles.red} />
            <span>
              <span className={styles.figureName}>Bills due</span>
              <span className={styles.figureNote}>{bills.count === 0 ? billsText : <Link href="/payments/ready" className={styles.figureLink}>{billsText}</Link>}</span>
            </span>
            <Amount value={bills.total} className={styles.figureValue} />
          </li>
          {unaccounted > 0 && (
            <li>
              <CircleAlert size={16} aria-hidden />
              <span>
                <span className={styles.figureName}>Unaccounted for</span>
                <span className={styles.figureNote}>
                  <Link href="/settings/balance-check" className={styles.figureLink}>
                    Found in your last balance check
                  </Link>
                </span>
              </span>
              <Amount value={unaccounted} className={styles.figureValue} />
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
