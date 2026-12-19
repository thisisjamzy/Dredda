import { amount } from '@/src/entities/Money';
import styles from './LedgerFigures.module.css';

export interface Figure {
  label: string;
  value: number;
  /** A count, not money. */
  count?: boolean;
  /** Left out on phones, where three fit. */
  wideOnly?: boolean;
}

/** The figures above a list, side by side. */
export function LedgerFigures({ figures }: { figures: Figure[] }) {
  return (
    <dl className={styles.figures}>
      {figures.map((f) => (
        <div key={f.label} className={`${styles.figure} ${f.wideOnly ? styles.wideOnly : ''}`}>
          <dt className={styles.label}>{f.label}</dt>
          <dd className={styles.value}>{f.count ? f.value : amount(f.value)}</dd>
        </div>
      ))}
    </dl>
  );
}
