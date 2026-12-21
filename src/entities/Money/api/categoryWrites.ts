'use client';

// Adding, explaining and archiving categories. createCategory is Dreda's
// createCategoryWrite (shared/firestore/categoryWrites.ts) with the notes
// kept as typed; the fields and the short ID are Dreda's.

import { getDocs, limit, query, updateDoc } from 'firebase/firestore';
import { categoriesRef, categoryRef } from '@/src/core/shared/firestore/refs';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import { setDocWithRef } from '@/src/core/shared/refs/registry';
import { categoryInput, type CategoryType } from '../model/categories';

async function createCategoryWrite(uid: string, name: string, type: CategoryType, notes: string): Promise<string> {
  const id = crypto.randomUUID();
  await setDocWithRef(uid, 'category', categoryRef(uid, id), { ...categoryInput(name, type, notes), group: null, archived: false });
  return id;
}

export const createCategory = guardWrite('createCategory', createCategoryWrite);

export async function updateCategory(uid: string, id: string, name: string, type: CategoryType, notes: string): Promise<void> {
  await updateDoc(categoryRef(uid, id), categoryInput(name, type, notes));
}

/** Archived ones leave every picker; entries keep them. */
export async function setCategoryArchived(uid: string, id: string, archived: boolean): Promise<void> {
  await updateDoc(categoryRef(uid, id), { archived });
}

const seeding = new Map<string, Promise<boolean>>();

/** First start (build brief D1): an account with no categories at all gets
 *  the starter list, written as any other category. Once per account; true
 *  when it wrote them. */
export function seedCategories(uid: string, groups: { type: CategoryType; names: string[] }[]): Promise<boolean> {
  const running = seeding.get(uid);
  if (running) return running;
  const run = (async () => {
    const any = await getDocs(query(categoriesRef(uid), limit(1)));
    if (!any.empty) return false;
    for (const g of groups) for (const name of g.names) await createCategoryWrite(uid, name, g.type, '');
    return true;
  })();
  seeding.set(uid, run);
  run.catch(() => seeding.delete(uid));
  return run;
}
