'use client';

// Income that arrives within a few days rather than on one date (James, 24
// December 2026). Shared by New basket and Edit basket.

import { Optional, windowWords, type BasketDraft } from '@/src/entities/Money';
import { Select } from '@/src/shared/ui';
import styles from './CreateBasket.module.css';

const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `The ${ord(i + 1)}` }));

export function IncomeWindowFields({ draft, set }: { draft: BasketDraft; set: (patch: Partial<BasketDraft>) => void }) {
  return (
    <Optional title="It arrives within a few days" note="Not always on the same date. Salary that comes before the month starts counts for that month." on={draft.windowOn} onChange={(windowOn) => set({ windowOn })}>
      <div className={styles.startFields}>
        <div className={styles.pair}>
          <Select label="From" showLabel value={String(draft.windowFrom)} options={DAYS} onChange={(v) => set({ windowFrom: Number(v) })} />
          <Select label="To" showLabel value={String(draft.windowTo)} options={DAYS} onChange={(v) => set({ windowTo: Number(v) })} align="end" />
        </div>
        <p className={styles.muted}>{windowWords(draft.windowFrom, draft.windowTo)}</p>
      </div>
    </Optional>
  );
}
