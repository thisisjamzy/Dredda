'use client';

// Adding, explaining and archiving categories.

import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import { openLedger } from '@/src/core/ledger/client';
import { categoryInput, type CategoryType } from '../model/categories';
import { Draft } from './ledgerDraft';

async function createCategoryWrite(_uid: string, name: string, type: CategoryType, notes: string): Promise<string> {
  const d = new Draft();
  const c = categoryInput(name, type, notes);
  const id = crypto.randomUUID();
  d.addCategory({ id, name: c.name, type: c.transactionType, notes: c.notes || null });
  await d.save();
  return id;
}

export const createCategory = guardWrite('createCategory', createCategoryWrite);

export async function updateCategory(_uid: string, id: string, name: string, type: CategoryType, notes: string): Promise<void> {
  const d = new Draft();
  const c = categoryInput(name, type, notes);
  d.setCategory(id, { name: c.name, type: c.transactionType, notes: c.notes || null });
  await d.save();
}

/** Archived ones leave every picker; entries keep them. */
export async function setCategoryArchived(_uid: string, id: string, archived: boolean): Promise<void> {
  const d = new Draft();
  d.setCategory(id, { visibility: archived ? 'archived' : 'visible' });
  await d.save();
}

const seeding = new Map<string, Promise<boolean>>();

/** First start (build brief D1): an account with no categories at all gets
 *  the starter list. Once per account; true when it wrote them. */
export function seedCategories(uid: string, groups: { type: CategoryType; names: string[] }[]): Promise<boolean> {
  const running = seeding.get(uid);
  if (running) return running;
  const run = (async () => {
    if (openLedger().categories.length) return false;
    const d = new Draft();
    for (const g of groups) for (const name of g.names) d.addCategory({ id: crypto.randomUUID(), name, type: g.type });
    await d.save();
    return true;
  })();
  seeding.set(uid, run);
  run.catch(() => seeding.delete(uid));
  return run;
}
