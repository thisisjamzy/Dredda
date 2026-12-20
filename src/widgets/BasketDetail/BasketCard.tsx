'use client';

import { motion } from 'motion/react';
import { Amount, type BasketPageView } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './BasketDetail.module.css';

/** The solid Dredda card: what is left (or saved), and a thin line of how far along it is. */
export function BasketCard({ card }: { card: BasketPageView['card'] }) {
  return (
    <section className={`${styles.card} ${card.tone === 'dark' ? styles.cardDark : ''}`} aria-labelledby="basket-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/login/pattern-white.svg" alt="" className={styles.pattern} />
      <div className={styles.cardTop}>
        <h2 id="basket-card" className={styles.cardLabel}>
          {card.label}
        </h2>
        <p className={styles.cardSub}>{card.sub}</p>
      </div>
      <div className={styles.cardBottom}>
        <p className={styles.cardFigure}>
          <Amount value={card.figure} currency />
        </p>
        <span className={styles.track} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(card.share * 100)} aria-label="How far along">
          <motion.span className={styles.fill} initial={{ scaleX: 0 }} animate={{ scaleX: card.share }} transition={spring} />
        </span>
        <p className={styles.cardLine}>{card.line}</p>
      </div>
    </section>
  );
}
