'use client';

import { useMemo, useState } from 'react';
import type { ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { amountOfEntry, firstShare, planChanges, shareOf, type PlanChange } from '@/src/entities/Money';

export interface PlanRowDraft {
  item: ItemMonth;
  /** As typed: digits only. */
  text: string;
  value: number;
}

/** The amounts typed while planning an income: what it already pays for, then what is added. */
export function usePlanUses(items: ItemMonth[], lineId: string) {
  // null: taken off the plan.
  const [typed, setTyped] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [baskets, setBaskets] = useState<string[]>([]);
  return useMemo(() => {
    const rows: PlanRowDraft[] = items
      .filter((i) => (i.type === 'Expense' || i.type === 'Savings') && !i.archived)
      .flatMap((item) => {
        const own = typed.get(item.itemId);
        const was = shareOf(item, lineId);
        if (own === null || (own === undefined && was <= 0.5 && !baskets.includes(item.bucketId))) return [];
        // Things in a basket made here start with their whole amount.
        const text = own ?? String(was > 0.5 ? was : firstShare(item, lineId, item.planned));
        return [{ item, text, value: amountOfEntry(text) }];
      });
    const amounts = new Map<string, number>(rows.map((r) => [r.item.itemId, r.value]));
    for (const [id, text] of typed) if (text === null) amounts.set(id, 0);
    const changes: PlanChange[] = planChanges(items, lineId, amounts);
    const set = (id: string, text: string | null) => setTyped((t) => new Map(t).set(id, text));
    return { rows, changes, used: rows.reduce((s, r) => s + r.value, 0), set, addBasket: (id: string) => setBaskets((b) => [...b, id]) };
  }, [items, lineId, typed, baskets]);
}

export type PlanUses = ReturnType<typeof usePlanUses>;
