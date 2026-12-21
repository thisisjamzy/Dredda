import styles from './KindKey.module.css';

/** The key under a list of entries (build brief B2): the grey and red
 *  circles, and what the asterisk means. */
export function KindKey({ className }: { className?: string }) {
  return (
    <p className={`${styles.key} ${className ?? ''}`}>
      <span className={styles.part}>
        <span className={`${styles.dot} ${styles.planned}`} aria-hidden />
        Planned
      </span>
      <span className={styles.part}>
        <span className={`${styles.dot} ${styles.off}`} aria-hidden />
        Not planned
      </span>
      <span className={styles.part}>
        <span className={styles.asterisk} aria-hidden>
          *
        </span>
        <span className="visually-hidden">An asterisk means</span> An emergency
      </span>
    </p>
  );
}
