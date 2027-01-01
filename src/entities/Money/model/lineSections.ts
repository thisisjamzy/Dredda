// One basket's lines in sections by how often and how they are spent
// (ledger kit L5): bills first, then what is spent bit by bit, then one
// time. Pure.

import type { Behaviour } from '@/src/core/ledger';
import type { Frequency } from '@/src/core/shared/firestore/types';
import { amount } from './format';

interface Kind {
  behaviour?: Behaviour;
  recurrence?: { frequency: Frequency; interval?: number; rule?: string | null } | null;
}

const ORDER = ['Every day', 'Every week', 'Every 2 weeks', 'Every month', 'Every 3 months', 'Every year', 'Spent bit by bit', 'Only if needed', 'One time'] as const;
export type LineSection = (typeof ORDER)[number];

export function sectionOf(i: Kind): LineSection {
  const r = i.recurrence;
  if (i.behaviour === 'bit_by_bit') return 'Spent bit by bit';
  if (i.behaviour === 'if_needed') return 'Only if needed';
  if (!r || r.frequency === 'Once') return 'One time';
  if (r.frequency === 'Daily') return 'Every day';
  if (r.frequency === 'Weekly') return (r.interval ?? 1) === 2 ? 'Every 2 weeks' : 'Every week';
  if (r.frequency === 'Quarterly' || (r.frequency === 'Monthly' && r.interval === 3)) return 'Every 3 months';
  return r.frequency === 'Yearly' ? 'Every year' : 'Every month';
}

/** The rows under their headings, in order. One kind only needs no heading. */
export function inSections<T extends { itemId: string }>(rows: T[], kinds: ReadonlyMap<string, Kind>): { title: LineSection | null; rows: T[] }[] {
  const by = new Map<LineSection, T[]>();
  for (const r of rows) {
    const s = sectionOf(kinds.get(r.itemId) ?? {});
    by.set(s, [...(by.get(s) ?? []), r]);
  }
  if (by.size < 2) return rows.length ? [{ title: null, rows }] : [];
  return ORDER.flatMap((title) => (by.has(title) ? [{ title, rows: by.get(title)! }] : []));
}

/** What a line spent bit by bit says in place of a date: "About 2 000 a working day". */
export function paceWords(s: { is: string; perDay: number | null; daysLeft: number | null; left: number }, spendDays: unknown): string | null {
  if (s.is !== 'left') return s.is === 'finished' ? 'All used' : null;
  if (s.perDay) return `About ${amount(s.perDay)} a ${spendDays === 'working' ? 'working day' : 'day'}${s.daysLeft ? `, ${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'} left` : ''}`;
  return s.daysLeft ? `${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'} left` : null;
}
