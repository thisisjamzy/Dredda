'use client';

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { patternOf, WalletCard, type WalletView } from '@/src/entities/Money';
import { staggerStep } from '@/src/shared/motion/tokens';
import { PressButton, PressLink } from '@/src/shared/ui';
import styles from './WalletGrid.module.css';

type Props = {
  wallets: WalletView[];
  /** The filter button and chips, from the screen. */
  tools: ReactNode;
  chips: ReactNode;
  onNew: () => void;
  /** Shown when filters leave nothing. */
  empty: ReactNode;
  /** A wallet just made, to bring in with a little more weight. */
  fresh?: string | null;
};

/** "Your wallets": the cards, each opening its wallet, then a New wallet tile. */
export function WalletGrid({ wallets, tools, chips, onNew, empty, fresh }: Props) {
  return (
    <section aria-labelledby="your-wallets" className={styles.section}>
      <div className={styles.head}>
        <h2 id="your-wallets" className={styles.h2}>
          Your wallets
        </h2>
        {tools}
      </div>
      {chips}
      {wallets.length === 0 ? (
        empty
      ) : (
        <ul className={styles.grid}>
          {wallets.map((w, i) => (
            <motion.li key={w.id} initial={{ opacity: 0, y: w.id === fresh ? 16 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * staggerStep }}>
              <PressLink href={`/wallets/${w.id}`} className={styles.link} liftOnHover aria-label={`${w.name}, open the wallet`}>
                <WalletCard id={w.id} name={w.name} type={w.type} balance={w.balance} tone={w.tone} colour={w.colour} pattern={patternOf(w)} />
              </PressLink>
            </motion.li>
          ))}
          <li className={styles.newTile}>
            <PressButton className={styles.newButton} liftOnHover onClick={onNew}>
              <span className={styles.plus} aria-hidden>
                <Plus size={22} />
              </span>
              New wallet
            </PressButton>
          </li>
        </ul>
      )}
    </section>
  );
}
