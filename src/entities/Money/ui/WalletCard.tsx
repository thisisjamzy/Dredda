import { walletCardNumber } from '@/src/core/viewmodels/wallets';
import { walletTone } from '../model/home';
import { Amount } from './Amount';
import styles from './WalletCard.module.css';

type Props = { id: string; name: string; type: string; balance: number };

/** A wallet as a card: its type, its name, the balance and a wallet number
 *  that is only for show (never a real card number). Colour by type. */
export function WalletCard({ id, name, type, balance }: Props) {
  const tone = walletTone(type);
  return (
    <div className={`${styles.card} ${styles[tone]}`}>
      <div>
        <p className={styles.type}>{type}</p>
        <p className={styles.name}>{name}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={tone === 'light' ? '/login/pattern-red.svg' : '/login/pattern-white.svg'} alt="" className={styles.pattern} />
      <div>
        <p className={styles.balance}>
          <Amount value={balance} currency />
        </p>
        <p className={styles.numberLabel}>Wallet number</p>
        <p className={styles.number}>{walletCardNumber(id)}</p>
      </div>
    </div>
  );
}
