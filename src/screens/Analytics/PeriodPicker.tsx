'use client';

import { useState } from 'react';
import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { analyticsPeriod, PERIOD_KINDS, type PeriodKind } from '@/src/entities/Money';
import { AnchoredMenu, PressButton } from '@/src/shared/ui';
import styles from './Analytics.module.css';

const NAMES: Record<PeriodKind, string> = { week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' };

/** Week, month, quarter or year, each saying what it is compared with. */
export function PeriodPicker({ kind, now, onChoose }: { kind: PeriodKind; now: Date; onChoose: (kind: PeriodKind) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.anchor}>
      <PressButton className={styles.period} aria-haspopup="menu" aria-expanded={open} aria-label={`Period: ${NAMES[kind]}`} onClick={() => setOpen((o) => !o)}>
        <CalendarDays size={18} aria-hidden />
        {NAMES[kind]}
        <ChevronDown size={16} aria-hidden />
      </PressButton>
      <AnchoredMenu open={open} onClose={() => setOpen(false)} label="Choose a period" className={styles.menu}>
        {PERIOD_KINDS.map((k) => (
          <PressButton
            key={k}
            role="menuitemradio"
            aria-checked={k === kind}
            className={`${styles.choice} ${k === kind ? styles.chosen : ''}`}
            onClick={() => {
              setOpen(false);
              onChoose(k);
            }}
          >
            <span className={styles.choiceText}>
              <span>{NAMES[k]}</span>
              <span className={styles.small}>{analyticsPeriod(k, now).choice}</span>
            </span>
            {k === kind && <Check size={18} aria-hidden className={styles.check} />}
          </PressButton>
        ))}
      </AnchoredMenu>
    </div>
  );
}
