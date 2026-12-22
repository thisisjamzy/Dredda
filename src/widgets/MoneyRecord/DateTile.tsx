import styles from './Record.module.css';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A row's day: "14 Mon", black when it is overdue. A list over many months says the month instead. */
export function DateTile({ date, dark = false, month = false }: { date: Date; dark?: boolean; month?: boolean }) {
  return (
    <span className={`${styles.tile} ${dark ? styles.tileDark : ''}`} aria-hidden>
      <span className={styles.strong}>{date.getDate()}</span>
      <span className={styles.tileWord}>{month ? date.toLocaleString('en-GB', { month: 'short' }) : WEEKDAY[date.getDay()]}</span>
    </span>
  );
}
