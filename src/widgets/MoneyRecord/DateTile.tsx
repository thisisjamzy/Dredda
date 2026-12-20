import styles from './Record.module.css';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A row's day: "14 Mon", black when it is overdue. */
export function DateTile({ date, dark = false }: { date: Date; dark?: boolean }) {
  return (
    <span className={`${styles.tile} ${dark ? styles.tileDark : ''}`} aria-hidden>
      <span className={styles.strong}>{date.getDate()}</span>
      <span className={styles.tileWord}>{WEEKDAY[date.getDay()]}</span>
    </span>
  );
}
