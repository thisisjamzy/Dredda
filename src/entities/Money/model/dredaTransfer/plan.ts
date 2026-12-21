// The plan of writes: every record of the file once, in the brief's order,
// as it is apart from three fields: createdBy and any top-level uid set to
// the signed-in user, and dredaImport set to this import's batch. Records
// already in Dredda with the same content are left out, and so are the
// legacy collections Dredda does not read. Records are never replayed
// through the aggregation writes: Dreda's stored balances, counters and
// payments already hold their effects.
//
// Pure: the records are decoded by the caller (Timestamps made for Firestore).

import type { TransferDoc } from './controls';
import { MANAGED, NOT_WRITTEN, WRITE_ORDER } from './format';
import type { ImportCheck } from './checks';

/** Collections whose rules ask for createdBy: it is set even when Dreda's record had none. */
const NEEDS_CREATED_BY = new Set(['transactions', 'transfers', 'allocations', 'overspendJustifications']);

export interface PlannedWrite {
  path: string;
  collection: string;
  data: Record<string, unknown>;
  /** settings documents and managed containers are merged, so Dredda's own fields on them stay. */
  merge: boolean;
}

export interface PlannedArchive {
  path: string;
}

export interface WritePlan {
  writes: PlannedWrite[];
  /** Starter wallets and categories set to archived (put back by Undo). */
  archive: PlannedArchive[];
  /** Records per collection that will be written. */
  counts: Record<string, number>;
}

export const BATCH_LIMIT = 400;

/** The record with only the import's own fields changed. */
export function importedData(collection: string, data: Record<string, unknown>, uid: string, batchId: string): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  if ('createdBy' in out || NEEDS_CREATED_BY.has(collection)) out.createdBy = uid;
  if ('uid' in out) out.uid = uid;
  out.dredaImport = batchId;
  return out;
}

const rank = (collection: string) => {
  const i = WRITE_ORDER.indexOf(collection);
  return i < 0 ? WRITE_ORDER.length : i;
};

export function planWrites(docs: TransferDoc[], check: Pick<ImportCheck, 'skip' | 'archive'>, uid: string, batchId: string): WritePlan {
  const skip = new Set(check.skip);
  const writes = docs
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => !skip.has(d.path) && !NOT_WRITTEN.has(d.collection))
    .sort((a, b) => rank(a.d.collection) - rank(b.d.collection) || a.i - b.i)
    .map(({ d }): PlannedWrite => ({ path: d.path, collection: d.collection, data: importedData(d.collection, d.data, uid, batchId), merge: d.collection === 'settings' || MANAGED.has(d.path) }));
  const counts = writes.reduce<Record<string, number>>((m, w) => ((m[w.collection] = (m[w.collection] ?? 0) + 1), m), {});
  return { writes, archive: check.archive.map((a) => ({ path: a.path })), counts };
}

/** The writes in batches of at most BATCH_LIMIT, archives in the last one. */
export function batchesOf<T>(items: T[], size = BATCH_LIMIT): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
