import Link from 'next/link';
import { Check, CircleAlert } from 'lucide-react';
import { Amount, type AnalyticsCard } from '@/src/entities/Money';
import { Plot } from './Plot';
import { Words } from './Words';
import styles from './AnalyticsCards.module.css';

/** One question: a figure and how it changed, one chart, one sentence. */
export function QuestionCard({ card }: { card: AnalyticsCard }) {
  const { tone, text } = card.change;
  return (
    <section className={styles.card} aria-labelledby={`q-${card.id}`}>
      <h2 id={`q-${card.id}`} className={styles.title}>
        {card.title}
      </h2>
      <p className={styles.figureLine}>
        <Amount value={card.figure} className={styles.figure} /> <span className={styles.unit}>{card.unit}</span>
      </p>
      <p className={`${styles.change} ${styles[tone]}`}>
        {tone === 'good' && <Check size={14} aria-hidden />}
        {tone === 'watch' && <CircleAlert size={14} aria-hidden />}
        <span>
          <Words text={text} />
        </span>
      </p>
      <div className={styles.chart}>
        <Plot chart={card.chart} label={card.title} />
      </div>
      <p className={styles.sentence}>
        <Words text={card.sentence} />
      </p>
      {card.link && (
        <Link href={card.link.href} className={styles.link}>
          {card.link.label}
        </Link>
      )}
    </section>
  );
}
