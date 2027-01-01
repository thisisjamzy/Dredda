'use client';

// What a page reads from the open ledger, in the shapes the page models
// know. In memory: nothing here costs a read.

import { useEffect, useMemo, useState } from 'react';
import { checksOf } from '../store';
import { checkRecords, type PageRecords } from '../view/records';
import { useLedgerData } from './LedgerProvider';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import type { FirestoreReconciliation } from '@/src/core/shared/firestore/types';

type Lists = { [K in keyof PageRecords as PageRecords[K] extends unknown[] ? K : never]: PageRecords[K] };
type One<K extends keyof Lists> = Lists[K] extends (infer T)[] ? T : never;

export interface ListState<T> {
  data: T[];
  loading: boolean;
  error: string | null;
}

const NONE: never[] = [];

/** One kind of record. `keep` picks some of them; `deps` is what it depends on. `off` reads nothing, such as in the preview. */
export function useRecords<K extends keyof Lists>(kind: K, keep: ((r: One<K>) => boolean) | null = null, deps: unknown[] = [], off = false): ListState<One<K>> {
  const l = useLedgerData();
  const all = l.status === 'ready' ? (l.records[kind] as One<K>[]) : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  const data = useMemo(() => (off || !all ? NONE : keep ? all.filter(keep) : all), [all, off, ...deps]);
  return { data, loading: !off && l.status !== 'ready' && l.status !== 'error', error: l.status === 'error' ? 'These records could not be read.' : null };
}

/** One record by its ID, or null. */
export function useOne<K extends keyof Lists>(kind: K, id: string, off = false): { data: One<K> | null; loading: boolean } {
  const { data, loading } = useRecords(kind, (r) => (r as { id: string }).id === id, [id], off);
  return { data: data[0] ?? null, loading };
}

/** The newest `most` of a list, by day and then by when it was saved. */
export const newest = <T extends { date: { toMillis(): number }; occurredAt?: { toMillis(): number } | null; createdAt?: { toMillis(): number } | null }>(list: T[], most: number): T[] =>
  [...list].sort((a, b) => b.date.toMillis() - a.date.toMillis() || (b.occurredAt?.toMillis() ?? 0) - (a.occurredAt?.toMillis() ?? 0) || (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)).slice(0, most);

/** Money to move that was settled another way, in a month. */
export function useSettledMoves(month: string): { id: string; fromId: string; toId: string; amount: number }[] {
  const l = useLedgerData();
  return (l.status === 'ready' && l.book.months.find((m) => m.id === month)?.settled) || NONE;
}

/** All of it at once. */
export function useAllRecords(): { records: PageRecords | null; loading: boolean; error: string | null } {
  const l = useLedgerData();
  return { records: l.status === 'ready' ? l.records : null, loading: l.status !== 'ready' && l.status !== 'error', error: l.status === 'error' ? 'These records could not be read.' : null };
}

/** Balance checks, newest first: read when a page shows them, and again when one is made. */
export function useChecks(off = false): ListState<FirestoreReconciliation> {
  const l = useLedgerData();
  const ready = !off && l.status === 'ready';
  const id = l.status === 'ready' ? l.ledger.id : null;
  // A check leaves its mark on the entries it made.
  const made = l.status === 'ready' ? new Set(l.book.entries.flatMap((e) => (e.checkId ? [e.checkId] : []))).size : 0;
  const [state, setState] = useState<{ for: string; data: FirestoreReconciliation[]; error: string | null } | null>(null);
  const key = `${id}:${made}`;
  useEffect(() => {
    if (!ready || !id) return;
    let on = true;
    checksOf(getFirebaseFirestore(), id).then((list) => on && setState({ for: key, data: checkRecords(list, ''), error: null }), (e: Error) => on && setState({ for: key, data: [], error: e.message }));
    return () => {
      on = false;
    };
  }, [ready, id, key]);
  return { data: state?.data ?? NONE, loading: !off && !state, error: state?.error ?? null };
}
