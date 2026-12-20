'use client';

import { motion } from 'motion/react';
import { Amount, fcfa, type WalletPart } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { Button } from '@/src/shared/ui';
import styles from './WalletDetail.module.css';

const DOT: Record<WalletPart['kind'], string> = { free: styles.dotIn, returns: styles.dotOut, savings: styles.dotSaved };
const BAR: Record<WalletPart['kind'], string> = { free: styles.splitPlanned, returns: styles.splitUnplanned, savings: styles.splitSaved };

/** "What is in it" (design page Wallets, section 9): the balance by where it
 *  came from, so returns waiting to be reinvested can be seen. */
export function WhatIsInIt({ balance, parts, nameOf, onReinvest, where }: { balance: number; parts: WalletPart[]; nameOf: (id: string) => string; onReinvest: (() => void) | null; where: string }) {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const title = (p: WalletPart) => (p.kind === 'free' ? 'Free money' : p.kind === 'savings' ? 'Savings' : `${nameOf(p.investmentId!)} returns`);
  const note = (p: WalletPart) => (p.kind === 'free' ? 'Income and transfers in' : p.kind === 'savings' ? 'Blocked, it stays put' : 'Back from an investment');
  return (
    <section aria-labelledby={`${where}-parts-title`} className={styles.sideSection}>
      <h2 id={`${where}-parts-title`} className={styles.h3}>
        What is in it
      </h2>
      <p className={styles.sub}>{fcfa(balance)}, by where it came from</p>
      <span className={styles.splitBar} aria-hidden>
        {parts.map((p) => (
          <motion.span key={`${p.kind}${p.investmentId ?? ''}`} className={BAR[p.kind]} initial={{ flexGrow: 0 }} animate={{ flexGrow: p.share }} transition={spring} />
        ))}
      </span>
      <dl className={styles.splitList}>
        {parts.map((p) => (
          <div key={`${p.kind}${p.investmentId ?? ''}`}>
            <dt>
              <span className={`${styles.dot} ${DOT[p.kind]}`} aria-hidden /> {title(p)}
            </dt>
            <dd>
              <Amount value={p.amount} />
            </dd>
            <dd className={styles.figNote}>
              {note(p)}, {pct(p.share)}
            </dd>
          </div>
        ))}
      </dl>
      <p className={`${styles.sub} ${styles.partsNote}`}>Spending uses free money first, then returns. Savings stay put unless you choose to spend them.</p>
      {onReinvest && (
        <Button variant="accent" block={false} className={styles.smallButton} onClick={onReinvest}>
          Reinvest returns
        </Button>
      )}
    </section>
  );
}
