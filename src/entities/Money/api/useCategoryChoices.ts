'use client';

// Every category with what it covers, live or the sample. In preview, ones
// made or explained here are kept in memory for the visit, so every picker
// and Settings show them at once.

import { useMemo, useSyncExternalStore } from 'react';
import { query } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { categoriesRef } from '@/src/core/shared/firestore/refs';
import type { FirestoreCategory } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import type { CategoryChoice, CategoryType } from '../model/categories';
import { SAMPLE_CATEGORY_NAMES } from './sampleBudget';
import { SAMPLE_CATEGORY_TYPES } from './sampleBaskets';
import { SAMPLE_ENTRY_LOOKUPS } from './sampleEntry';

export type CategoryRow = CategoryChoice & { archived: boolean };

const SAMPLE_NOTES: Record<string, string> = {
  'cat-food': 'Groceries and the market. Eating out has its own.',
  'cat-transport': 'Taxis, buses and fuel.',
  'cat-business': 'What the shop takes in.',
  'cat-phone': 'Airtime, data and the home internet.',
};

function sampleRows(): CategoryRow[] {
  const rows = new Map<string, CategoryRow>();
  for (const [id, name] of Object.entries(SAMPLE_CATEGORY_NAMES)) rows.set(id, { id, name, type: (SAMPLE_CATEGORY_TYPES[id] ?? 'Expense') as CategoryType, notes: SAMPLE_NOTES[id] ?? '', archived: false });
  for (const c of SAMPLE_ENTRY_LOOKUPS.categories) if (!rows.has(c.id)) rows.set(c.id, { id: c.id, name: c.name, type: c.type as CategoryType, notes: SAMPLE_NOTES[c.id] ?? '', archived: false });
  rows.set('cat-old-rent', { id: 'cat-old-rent', name: 'Old flat rent', type: 'Expense', notes: 'Before the move in March.', archived: true });
  return [...rows.values()];
}

// ---- The preview's changes, for this visit only ----
let previewRows: CategoryRow[] | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
const snapshot = () => previewRows;

/** Keeps a category made or changed in preview. */
export function keepPreviewCategory(row: CategoryRow): void {
  const now = previewRows ?? sampleRows();
  previewRows = now.some((c) => c.id === row.id) ? now.map((c) => (c.id === row.id ? row : c)) : [...now, row];
  listeners.forEach((l) => l());
}

/** Every category, archived ones included. */
export function useCategoryRows(): { loading: boolean; failed: boolean; preview: boolean; rows: CategoryRow[] } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data, loading, error } = useFirestoreCollection<FirestoreCategory>(useMemo(() => (uid ? query(categoriesRef(uid)) : null), [uid]));
  const kept = useSyncExternalStore(subscribe, snapshot, () => null);
  const rows = useMemo(
    () => (preview ? (kept ?? sampleRows()) : data.map((c) => ({ id: c.id, name: c.name, type: c.transactionType, notes: c.notes ?? '', archived: Boolean(c.archived) }))),
    [preview, kept, data],
  );
  return { loading: preview === null || (!preview && loading), failed: Boolean(error), preview: preview === true, rows };
}
