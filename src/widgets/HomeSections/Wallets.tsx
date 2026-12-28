import Link from 'next/link';
import { WalletCard, type HomeWallet } from '@/src/entities/Money';
import { PressLink } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

/** Four wallet cards on tablet and web; a row that scrolls on a phone. */
export function Wallets({ wallets }: { wallets: HomeWallet[] }) {
  return (
    <section aria-labelledby="wallets-title">
      <div className={styles.sectionHead}>
        <h2 id="wallets-title" className={styles.h2}>
          Wallets
        </h2>
        <Link href="/wallets" className={styles.headLink}>
          <span className={styles.wideText}>See all wallets</span>
          <span className={styles.phoneText}>See all</span>
        </Link>
      </div>
      {wallets.length === 0 ? (
        <p className={styles.empty}>
          No wallets yet. <Link href="/wallets">Add the first one</Link> with what it holds today.
        </p>
      ) : (
        <ul className={styles.walletRow}>
          {wallets.slice(0, 4).map((w) => (
            <li key={w.id}>
              <PressLink href={`/wallets/${w.id}`} className={styles.walletLink} aria-label={`${w.name}, open the wallet`}>
                <WalletCard id={w.id} name={w.name} type={w.type} balance={w.balance} tone={w.tone} colour={w.colour} />
              </PressLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
