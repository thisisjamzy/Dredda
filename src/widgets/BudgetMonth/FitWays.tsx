'use client';

import { CalendarDays, Vault, Wallet } from 'lucide-react';
import type { FitWay } from '@/src/entities/Money';
import { PressButton } from '@/src/shared/ui';
import styles from './BudgetPages.module.css';

const ICON = { wallet: Wallet, later: CalendarDays, pause: Vault };

/** "Ways to make it fit": for a month ahead that plans more than it expects. */
export function FitWays({ ways, busy, onUse }: { ways: FitWay[]; busy: boolean; onUse: (way: FitWay) => void }) {
  return (
    <section className={styles.fit} aria-labelledby="fit-ways">
      <h2 id="fit-ways" className={styles.h2}>
        Ways to make it fit
      </h2>
      <p className={styles.muted}>Pick one, or mix them.</p>
      <ul>
        {ways.map((w) => {
          const Icon = ICON[w.kind];
          return (
            <li key={w.key} className={styles.fitRow}>
              <Icon size={20} aria-hidden className={styles.red} />
              <span className={styles.fitText}>
                <span className={styles.name}>{w.title}</span>
                <span className={styles.small}>{w.note}</span>
              </span>
              <PressButton className={styles.link} disabled={busy} aria-label={`${w.action}: ${w.title}`} onClick={() => onUse(w)}>
                {w.action}
              </PressButton>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
