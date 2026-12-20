import { CalendarDays, CircleAlert, Check, Flag, Hourglass, ListChecks, Repeat, ShoppingBasket, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';
import type { BasketStat, StatIcon } from '@/src/entities/Money';
import styles from './BasketDetail.module.css';

const ICON: Record<StatIcon, LucideIcon> = {
  paid: Check,
  next: CalendarDays,
  wallet: Wallet,
  ends: Repeat,
  usually: TrendingUp,
  biggest: CircleAlert,
  items: ShoppingBasket,
  month: CalendarDays,
  repeat: Repeat,
  goal: Flag,
  started: CalendarDays,
  togo: Hourglass,
};

/** The plain figures beside the card: six on computers, the first four on phones and tablets. */
export function BasketStats({ stats }: { stats: BasketStat[] }) {
  return (
    <dl className={styles.stats}>
      {stats.map((s, i) => {
        const Icon = ICON[s.icon] ?? ListChecks;
        return (
          <div key={s.label} className={`${styles.stat} ${i >= 4 ? styles.statWide : ''}`}>
            <dt className={styles.statLabel}>
              <Icon size={16} aria-hidden className={styles.red} />
              {s.label}
            </dt>
            <dd className={styles.statValue}>{s.value}</dd>
            <dd className={styles.statNote}>{s.note}</dd>
          </div>
        );
      })}
    </dl>
  );
}
