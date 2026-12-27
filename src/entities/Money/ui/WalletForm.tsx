'use client';

import { Banknote, CreditCard, Landmark, Lock, LockOpen, Smartphone, Vault, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { PressButton, Switch } from '@/src/shared/ui';
import { spring } from '@/src/shared/motion/tokens';
import { CARD_TONES, CARD_TONE_NAMES, WALLET_TYPES, WALLET_USES } from '../model/wallets';
import type { WalletTone } from '../model/home';
import styles from './WalletForm.module.css';

const TYPE_ICONS: Record<string, LucideIcon> = {
  'Current Account': Landmark,
  'Mobile Money': Smartphone,
  Cash: Banknote,
  'Savings Account': Vault,
  'Prepaid Card': CreditCard,
};

/** "What type of wallet is it?": five choices with icons. */
export function TypeChoice({ value, onChange, extra }: { value: string; onChange: (type: string) => void; extra?: string | null }) {
  // A Dreda wallet may have a type the form no longer offers ("Debit Card"); keep it choosable.
  const types = extra && !(WALLET_TYPES as readonly string[]).includes(extra) ? [...WALLET_TYPES, extra] : [...WALLET_TYPES];
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>What type of wallet is it?</legend>
      <div className={styles.types} role="radiogroup">
        {types.map((t) => {
          const Icon = TYPE_ICONS[t] ?? CreditCard;
          const on = t === value;
          return (
            <PressButton key={t} role="radio" aria-checked={on} className={`${styles.type} ${on ? styles.on : ''}`} onClick={() => onChange(t)}>
              <Icon size={18} aria-hidden className={styles.typeIcon} />
              {t}
            </PressButton>
          );
        })}
      </div>
    </fieldset>
  );
}

/** "What will you use it for?": one choice, as pills. */
export function UseChoice({ value, onChange }: { value: string | null; onChange: (use: string) => void }) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>What will you use it for?</legend>
      <div className={styles.uses} role="radiogroup">
        {WALLET_USES.map((u) => (
          <PressButton key={u} role="radio" aria-checked={u === value} className={`${styles.use} ${u === value ? styles.on : ''}`} onClick={() => onChange(u)}>
            {u}
          </PressButton>
        ))}
      </div>
    </fieldset>
  );
}

/** "Card colour": twelve swatches. */
export function ToneChoice({ value, onChange }: { value: WalletTone; onChange: (tone: WalletTone) => void }) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Card colour</legend>
      <div className={styles.tones} role="radiogroup">
        {CARD_TONES.map((t) => (
          <PressButton key={t} role="radio" aria-checked={t === value} aria-label={CARD_TONE_NAMES[t]} className={styles.toneButton} onClick={() => onChange(t)}>
            <span className={`${styles.swatch} ${styles[t]}`} />
            {t === value && <motion.span layoutId="tone-ring" transition={spring} className={styles.ring} />}
          </PressButton>
        ))}
      </div>
    </fieldset>
  );
}

/** The "Block this money" box with its switch. */
export function BlockChoice({ blocked, onChange }: { blocked: boolean; onChange: (next: boolean) => void }) {
  const Icon = blocked ? Lock : LockOpen;
  return (
    <div className={styles.blockBox}>
      <Switch
        checked={blocked}
        onChange={onChange}
        className={styles.blockRow}
        label={
          <span className={styles.blockLabel}>
            <Icon size={18} aria-hidden className={styles.lockIcon} />
            {blocked ? 'Money is blocked' : 'Block this money'}
          </span>
        }
      />
      <p className={styles.blockNote}>
        {blocked ? 'Counted as savings. You can move it to another wallet, but you cannot spend it from here.' : 'Keep it as savings. You cannot spend it until you unblock it.'}
      </p>
    </div>
  );
}
