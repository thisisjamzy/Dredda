'use client';

// Visible, archived or deleted (James, 28 December 2026), for a basket's
// lines and for income kept on its own. Delete always works: the line is
// never shown or counted again, and the money recorded against it stays
// where it is. Archive keeps it among archived items. Both can be undone.

import { monthOf } from '@/src/core/ledger';
import { openLedger } from '@/src/core/ledger/client';
import type { ItemVisibility } from '@/src/core/shared/firestore/types';
import { Draft, type Undo } from './ledgerDraft';
import { setUntil } from './planDraft';

export const visibilityOf = (i: { visibility?: ItemVisibility | null; archived?: boolean | null }): ItemVisibility =>
  i.visibility === 'deleted' ? 'deleted' : i.visibility === 'archived' || i.archived ? 'archived' : 'visible';

/** How many records point at the line: entries, and plan moved to or from it. */
export async function recordsOn(_uid: string, itemId: string): Promise<number> {
  const { book } = openLedger();
  return book.active.filter((e) => e.forItemId === itemId || e.sourceItemId === itemId).length + book.changes.filter((c) => c.kind === 'plan_moved' && c.status === 'active' && (c.itemId === itemId || c.toItemId === itemId)).length;
}

/** 'gone' when nothing was recorded against it, 'hidden' when something was. */
export async function deleteItem(uid: string, _basketId: string | null, itemId: string): Promise<'gone' | 'hidden'> {
  const records = await recordsOn(uid, itemId);
  const d = new Draft();
  d.setItem(itemId, { visibility: 'deleted' });
  await d.save();
  return records ? 'hidden' : 'gone';
}

/** Brings a deleted or archived line back (Undo). */
export async function showItem(_uid: string, _basketId: string | null, itemId: string): Promise<void> {
  const d = new Draft();
  d.setItem(itemId, { visibility: 'visible' });
  await d.save();
}

/** It stops after `lastMonth`, and what was recorded stays in its months. */
export async function archiveItem(_uid: string, _basketId: string | null, itemId: string, lastMonth: string): Promise<Undo> {
  const d = new Draft();
  setUntil(d, itemId, lastMonth);
  d.setItem(itemId, { visibility: 'archived' });
  return d.save();
}

export { monthOf };
