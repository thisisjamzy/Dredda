import styles from './StatusBarTint.module.css';

/** Makes the phone's status bar (time, battery) red on a page whose top is
 *  red. Safari 26 on iPhone no longer reads theme-color: it tints the bar
 *  from the html and body background, or from an element fixed to the top.
 *  So while this is on the page, html and body are red and a red strip sits
 *  under the bar. The page itself must paint its own background.
 *  `phoneOnly`: for pages that are red at the top on a phone only. */
export function StatusBarTint({ phoneOnly = false }: { phoneOnly?: boolean }) {
  return <span className={`${styles.strip} ${phoneOnly ? styles.phoneOnly : styles.always}`} aria-hidden />;
}
