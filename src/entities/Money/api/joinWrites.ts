'use client';

// Join two lines that are really the same payment (James, 27 and 28 December
// 2026). Every entry linked to the extra one moves to the one kept, then the
// extra one goes. The kept line's plan stays as it is.

import { openLedger } from '@/src/core/ledger/client';
import { Refused } from '@/src/core/ledger/store';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { Draft } from './ledgerDraft';

export interface JoinPreview {
  payments: number;
  moves: number;
  /** Budget moved into or out of the extra item, still in force: join refuses until they are undone. */
  blocked: number;
}

function linked(itemId: string) {
  const { book } = openLedger();
  const entries = book.active.filter((e) => e.forItemId === itemId || e.sourceItemId === itemId);
  return { entries, blocked: book.changes.filter((c) => c.kind === 'plan_moved' && c.status === 'active' && (c.itemId === itemId || c.toItemId === itemId)).length };
}

/** What joining `extraId` into the kept item would move. */
export async function joinPreview(_uid: string, extraId: string): Promise<JoinPreview> {
  const l = linked(extraId);
  return { payments: l.entries.filter((e) => e.type !== 'transfer').length, moves: l.entries.filter((e) => e.type === 'transfer').length, blocked: l.blocked };
}

/** Joins `extraId` into `keepId` (same basket). */
export async function joinItems(_uid: string, _basketId: string, keepId: string, extraId: string, _ctx?: CurrencyContext): Promise<void> {
  if (keepId === extraId) throw new Refused('Choose another item to join.');
  const l = linked(extraId);
  if (l.blocked > 0) throw new Refused('Budget was moved into or out of that item. Undo those moves first, then join them.');
  const d = new Draft();
  for (const e of l.entries) d.setEntry(e.id, { ...(e.forItemId === extraId ? { forItemId: keepId } : {}), ...(e.sourceItemId === extraId ? { sourceItemId: keepId } : {}) });
  d.setItem(extraId, { visibility: 'deleted' });
  await d.save();
}
