'use client';

import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { monthShortYear, type MonthChoice } from '@/src/entities/Money';
import { AnchoredMenu, PressButton } from '@/src/shared/ui';
import styles from './MonthPicker.module.css';

/** The small month under a card's label, and the months it opens. */
export function MonthPicker({ month, choices, onChoose }: { month: string; choices: MonthChoice[]; onChoose: (month: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.anchor}>
      <PressButton className={styles.button} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {monthShortYear(month)}
        <ChevronDown size={14} aria-hidden />
      </PressButton>
      <AnchoredMenu open={open} onClose={() => setOpen(false)} label="Choose a month" className={styles.menu}>
        {choices.map((c) => (
          <PressButton
            key={c.month}
            role="menuitemradio"
            aria-checked={c.month === month}
            className={`${styles.item} ${c.month === month ? styles.on : ''}`}
            onClick={() => {
              setOpen(false);
              onChoose(c.month);
            }}
          >
            <span className={styles.text}>
              <span>{c.label}</span>
              <span className={styles.note}>{c.line}</span>
            </span>
            {c.month === month && <Check size={18} aria-hidden className={styles.check} />}
          </PressButton>
        ))}
      </AnchoredMenu>
    </div>
  );
}
