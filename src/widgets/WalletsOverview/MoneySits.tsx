'use client';

import { Eye, EyeOff } from 'lucide-react';
import { motion } from 'motion/react';
import { Amount, useHiddenAmounts, whereMoneySits, type WalletView, unit } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { IconButton } from '@/src/shared/ui';
import styles from './WalletsOverview.module.css';

/** "Where your money sits": the account balance, then a bar per wallet,
 *  pale red for spendable money and grey for money blocked as savings. */
export function MoneySits({ wallets, total }: { wallets: WalletView[]; total: number }) {
  const [hidden, setHidden] = useHiddenAmounts();
  const bars = whereMoneySits(wallets);
  return (
    <section aria-labelledby="sits-title" className={styles.sits}>
      <div className={styles.head}>
        <h2 id="sits-title" className={styles.h2}>
          Where your money sits
        </h2>
        <IconButton icon={hidden ? Eye : EyeOff} label={hidden ? 'Show amounts' : 'Hide amounts'} tone="tonal" onClick={() => setHidden(!hidden)} />
      </div>
      <p className={styles.total}>
        <Amount value={total} />
        <span className={styles.unit}> {unit()}</span>
      </p>
      <ul className={styles.bars}>
        {bars.map((b) => (
          <li key={b.id} className={styles.bar}>
            <span className={styles.barLabel}>{b.label}</span>
            <span className={styles.track} aria-hidden>
              <motion.span
                className={`${styles.fill} ${b.savings ? styles.fillSavings : ''}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: Math.max(b.share, 0.02) }}
                transition={spring}
              />
            </span>
            <span className={styles.barAmount}>
              <Amount value={b.balance} />
            </span>
          </li>
        ))}
      </ul>
      <p className={styles.legend}>
        <span>
          <span className={styles.dot} aria-hidden /> Spendable
        </span>
        <span>
          <span className={`${styles.dot} ${styles.dotSavings}`} aria-hidden /> Blocked as savings
        </span>
      </p>
    </section>
  );
}
