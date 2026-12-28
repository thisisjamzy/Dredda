import { walletCardNumber } from '@/src/core/viewmodels/wallets';
import { isLightTone, walletTone, type WalletTone } from '../model/home';
import { isLightColour } from '../model/wallets';
import { Amount } from './Amount';
import styles from './WalletCard.module.css';

type Props = {
  id: string;
  name: string;
  type: string;
  balance: number;
  /** The colour chosen for the card; else the type's. */
  tone?: WalletTone;
  /** A colour of their own (hex), over the tone. */
  colour?: string | null;
  /** Savings and blocked wallets wear the leaf; the rest the coin. */
  pattern?: 'coin' | 'growth';
  /** A wallet still being made has no number yet: show this one. */
  number?: string;
  size?: 'md' | 'lg';
};

const PATTERN: Record<'coin' | 'growth', Record<'onDark' | 'onLight', string>> = {
  coin: { onDark: '/login/pattern-white.svg', onLight: '/login/pattern-red.svg' },
  growth: { onDark: '/wallets/pattern-growth-white.svg', onLight: '/wallets/pattern-growth.svg' },
};

/** A wallet as a card: its type, its name, the balance and a wallet number
 *  that is only for show (never a real card number). */
export function WalletCard({ id, name, type, balance, tone, colour, pattern = type === 'Savings Account' ? 'growth' : 'coin', number, size = 'md' }: Props) {
  const look = tone ?? walletTone(type);
  const light = colour ? isLightColour(colour) : isLightTone(look);
  return (
    <div className={`${styles.card} ${colour ? '' : styles[look]} ${light ? styles.light : ''} ${size === 'lg' ? styles.lg : ''}`} style={colour ? { background: colour } : undefined}>
      <div>
        <p className={styles.type}>{type}</p>
        <p className={styles.name}>{name || 'New wallet'}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={PATTERN[pattern][light ? 'onLight' : 'onDark']} alt="" className={`${styles.pattern} ${styles[pattern]}`} />
      <div>
        <p className={styles.balance}>
          <Amount value={balance} currency />
        </p>
        <p className={styles.numberLabel}>Wallet number</p>
        <p className={styles.number}>{number ?? walletCardNumber(id)}</p>
      </div>
    </div>
  );
}
