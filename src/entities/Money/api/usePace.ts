'use client';

// How far what is left of each bit by bit line goes, this month.

import { useMemo } from 'react';
import { dayFromDate, duesOf, lastDay, lineState } from '@/src/core/ledger';
import { useLedgerData } from '@/src/core/ledger/client';
import { paceWords } from '../model/lineSections';

export function usePace(basketId: string, month: string): ReadonlyMap<string, string> {
  const l = useLedgerData();
  const book = l.status === 'ready' ? l.book : null;
  return useMemo(() => {
    const out = new Map<string, string>();
    const today = dayFromDate(new Date());
    if (!book || !today.startsWith(month)) return out;
    for (const i of book.itemsIn.get(basketId) ?? []) {
      if (i.direction !== 'out' || i.behaviour.at(-1)?.is !== 'bit_by_bit') continue;
      const due = duesOf(book, i, lastDay(month)).dues.filter((d) => d.period?.startsWith(month) && (d.period.length === 7 || d.period <= today)).at(-1);
      const words = due ? paceWords(lineState(book, i, due, today), i.spendDays) : null;
      if (words) out.set(i.id, words);
    }
    return out;
  }, [book, basketId, month]);
}
