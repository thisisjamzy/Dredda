import { AlertCircle, Check, Wallet } from 'lucide-react';
import { monthWord, type Lesson } from '@/src/entities/Money';
import styles from './BudgetMonth.module.css';

const ICONS = { check: Check, alert: AlertCircle, wallet: Wallet };

/** "What November taught you": a past month in three plain lines. */
export function Lessons({ lessons, month }: { lessons: Lesson[]; month: string }) {
  if (lessons.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby="lessons">
      <h2 id="lessons" className={styles.h2}>
        What {monthWord(month)} taught you
      </h2>
      <ul className={styles.lessons}>
        {lessons.map((l) => {
          const Icon = ICONS[l.icon];
          return (
            <li key={l.text}>
              <Icon size={18} aria-hidden className={styles.red} />
              <span>{l.text}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
