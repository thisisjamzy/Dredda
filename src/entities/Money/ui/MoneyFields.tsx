'use client';

import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Info } from 'lucide-react';
import { spring } from '@/src/shared/motion/tokens';
import { Select, Switch, TextField } from '@/src/shared/ui';
import { dateOfDay } from '../model/basketForm';
import { typedAmount } from '../model/entry';
import { amount as group } from '../model/format';
import styles from './MoneyForms.module.css';

/** The forms of Debts and Investments share their look. */
export { styles as formStyles };

/** A date field's day as a date; the field only ever gives a real one. */
export const toDate = (day: string) => dateOfDay(day) ?? new Date(NaN);

/** A switch with a line under its name; what it needs opens below it. */
export function Optional({ title, note, on, onChange, children }: { title: string; note: string; on: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  return (
    <div className={styles.optional}>
      <Switch
        checked={on}
        onChange={onChange}
        className={styles.switch}
        label={
          <span className={styles.switchText}>
            <span className={styles.strong}>{title}</span>
            <span className={styles.note}>{note}</span>
          </span>
        }
      />
      <AnimatePresence initial={false}>
        {on && children && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
            <div className={styles.optionalBody}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** An amount in an ordinary field. */
export function AmountField({ label, value, onChange }: { label: string; value: string; onChange: (digits: string) => void }) {
  const n = Number(value);
  return <TextField label={label} inputMode="numeric" autoComplete="off" placeholder="0" suffix="FCFA" value={value && Number.isInteger(n) ? group(n) : value} onChange={(e) => onChange(typedAmount(e.target.value))} />;
}

export const NO_WALLET = 'none';

/** A wallet, or none when no money moved through one. */
export function WalletField({ label, value, onChange, wallets, none }: { label: string; value: string | null; onChange: (id: string | null) => void; wallets: { id: string; name: string }[]; none?: string }) {
  return (
    <Select
      showLabel
      label={label}
      value={value ?? NO_WALLET}
      display={value ? undefined : (none ?? 'Choose a wallet')}
      options={[...wallets.map((w) => ({ value: w.id, label: w.name })), ...(none ? [{ value: NO_WALLET, label: none }] : [])]}
      onChange={(v) => onChange(v === NO_WALLET ? null : v)}
    />
  );
}

/** What saving will do, in a quiet box. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className={styles.info} role="status">
      <Info size={18} aria-hidden />
      <span>{children}</span>
    </p>
  );
}
