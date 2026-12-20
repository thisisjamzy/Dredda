'use client';

import { motion } from 'motion/react';
import { Lock } from 'lucide-react';
import { headlineStep, reveal } from '@/src/shared/motion/tokens';
import { month } from '../content';
import { CountUp, Reveal, SectionHead } from '../parts';
import styles from '../Landing.module.css';

export function Month() {
  const { ahead, planned, locked } = month;
  return (
    <section className={`container ${styles.section}`}>
      <SectionHead title={month.title} lead={month.lead} />
      <div className={styles.bento}>
        <Reveal className={`${styles.cell} ${styles.cellBlack}`}>
          <h3 className={styles.cellTitle}>{ahead.title}</h3>
          <p className="text-body-sm">{ahead.text}</p>
          <div className={styles.bars} aria-hidden>
            {ahead.bars.map((b, i) => (
              <div key={b.label} className={styles.barColumn}>
                <div className={styles.barSpace}>
                  <motion.div
                    className={i === ahead.bars.length - 1 ? styles.barRed : styles.bar}
                    style={{ height: `${b.share * 100}%`, originY: 1 }}
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true }}
                    transition={{ ...reveal, delay: i * headlineStep }}
                  />
                </div>
                <span className="text-caption">{b.label}</span>
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal index={1} className={styles.cell}>
          <h3 className={styles.cellTitle}>{planned.title}</h3>
          <div className={styles.cellFoot}>
            <p className={styles.bigFigure}>
              <CountUp value={planned.percent} suffix="%" />
            </p>
            <p className="text-caption text-muted">{planned.caption}</p>
            <div className={styles.segments} aria-hidden>
              {Array.from({ length: planned.segments }, (_, i) => (
                <span key={i} className={i < planned.filled ? styles.segmentOn : styles.segment} />
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal index={2} className={styles.cell}>
          <h3 className={styles.cellTitle}>{locked.title}</h3>
          <p className="text-body-sm text-muted">{locked.text}</p>
          <div className={styles.cellFoot} role="img" aria-label="A savings account called Rainy day with 188 000 FCFA, 12 000 of it added this month">
            <div className={styles.cardBehind} />
            <div className={styles.savings}>
              <span className={styles.savingsIcon}>
                <Lock size={20} />
              </span>
              <span className={styles.spendWords}>
                <span className="text-caption text-muted">Savings Account</span>
                <strong>Rainy day</strong>
              </span>
              <span className={styles.savingsAmount}>188 000 FCFA</span>
              <span className={styles.savingsNote}>+12 000 this month</span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
