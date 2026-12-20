'use client';

import { motion } from 'motion/react';
import { ArrowRight, Check } from 'lucide-react';
import { amount, dayWord, type MovePair } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { PressButton } from '@/src/shared/ui';
import styles from './BudgetPages.module.css';

type Props = {
  pairs: MovePair[];
  /** Recording is for the month running now or before it. */
  canRecord: boolean;
  onRecord: (pair: MovePair) => void;
  onOther: (pair: MovePair) => void;
};

const when = (p: MovePair) => {
  if (p.left > 0.5) return [p.by ? `Needed by ${dayWord(p.by)}` : '', p.forWhat].filter(Boolean).join(', ');
  if (p.settled > 0.5) return 'Paid another way';
  return p.doneOn ? `Done on ${dayWord(p.doneOn)}` : 'Done';
};

/** Every pair of wallets, how much has gone between them, and what is left. */
export function MovePairs({ pairs, canRecord, onRecord, onOther }: Props) {
  return (
    <section aria-labelledby="move-pairs">
      <h2 id="move-pairs" className="visually-hidden">
        Pairs of wallets
      </h2>
      <ul>
        {pairs.map((p) => {
          const done = p.left <= 0.5;
          return (
            <li key={p.key} className={styles.movePair}>
              <div className={styles.moveMain}>
                <p className={styles.moveName}>
                  {p.fromName}
                  <ArrowRight size={16} aria-label="to" />
                  {p.toName}
                </p>
                <p className={styles.muted}>{when(p)}</p>
                <span className={styles.track} aria-hidden>
                  <motion.span className={done ? styles.fillGrey : styles.fillRed} initial={{ scaleX: 0 }} animate={{ scaleX: p.total > 0 ? Math.min(1, (p.moved + p.settled) / p.total) : 1 }} transition={spring} />
                </span>
                <p className={styles.small}>
                  {amount(p.moved)} of {amount(p.total)} moved
                </p>
              </div>
              <div className={styles.moveEnd}>
                {done ? (
                  <span className={styles.doneChip}>
                    <Check size={14} aria-hidden />
                    Done
                  </span>
                ) : (
                  <>
                    <span className={styles.moveLeft}>{amount(p.left)}</span>
                    {canRecord && (
                      <>
                        <PressButton className={styles.outline} aria-label={`Record move, ${p.fromName} to ${p.toName}`} onClick={() => onRecord(p)}>
                          Record move
                        </PressButton>
                        <PressButton className={styles.link} aria-label={`Paid another way, ${p.fromName} to ${p.toName}`} onClick={() => onOther(p)}>
                          Paid another way
                        </PressButton>
                      </>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
