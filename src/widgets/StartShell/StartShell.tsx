import Image from 'next/image';
import type { ReactNode } from 'react';
import styles from './StartShell.module.css';

type Props = {
  /** Computers: the walkthrough lays its picture beside the words. */
  wide?: boolean;
  /** Skip, Skip for now: top right of the card. */
  skip?: ReactNode;
  children: ReactNode;
};

/** First start and the money check-in (build brief D1, D2): the logo, and a
 *  white card in the middle of an off-white page. Phones: the card is the page. */
export function StartShell({ wide = false, skip, children }: Props) {
  return (
    <div className={styles.page}>
      <Image src="/brand/dredda-logo-colour.svg" alt="Dredda" width={104} height={24} loading="eager" className={styles.logo} />
      <main className={`${styles.card} ${wide ? styles.wide : ''}`}>
        {skip && <div className={styles.skip}>{skip}</div>}
        {children}
      </main>
    </div>
  );
}

/** The small grey Skip at the card's corner. */
export function SkipLink({ onClick, children = 'Skip' }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" className={styles.skipButton} onClick={onClick}>
      {children}
    </button>
  );
}
