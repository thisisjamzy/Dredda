'use client';

// "Bring your Dreda data": the Firestore half. Reads what Dredda holds,
// writes the plan in batches of at most 400 (records as they are, never
// through the aggregation writes), claims each ref, rebuilds the stats,
// reads everything back for the proof, and records the run in
// users/{uid}/migrations/00-dreda-import. Undo deletes every document with
// the batch, puts back what the import archived or replaced, and is only
// possible while that record says undoable (firestore.rules checks it).

import { collection, doc, getDoc, getDocFromServer, getDocsFromServer, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, type DocumentData, type DocumentReference, type Query } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { recalcBucketTotals } from '@/src/core/shared/firestore/aggregation';
import { addClaim, dropClaim } from '@/src/core/shared/refs/claims';
import type { RefKind } from '@/src/core/shared/refs/format';
import { DEFAULT_TIME_ZONE } from '@/src/core/viewmodels/transactionTime';
import {
  batchesOf,
  buildTransfer,
  STATS_COLLECTIONS,
  decodeRows,
  decodeValue,
  encodeValue,
  KNOWN_MIGRATIONS,
  MANAGED,
  rebuildStatsFrom,
  REPLACED,
  TRANSFER_COLLECTIONS,
  WRITE_ORDER,
  type DreddaHolds,
  type Encoded,
  type HeldDoc,
  type PlannedWrite,
  type Proof,
  type TransferPackage,
  type WritePlan,
} from '../model/dredaTransfer';

export const IMPORT_RECORD_ID = '00-dreda-import';

const db = () => getFirebaseFirestore();
const pathRef = (uid: string, path: string) => doc(db(), 'users', uid, ...path.split('/')) as DocumentReference<DocumentData>;
const colRef = (uid: string, path: string) => collection(db(), 'users', uid, ...path.split('/'));
const recordRef = (uid: string) => pathRef(uid, `migrations/${IMPORT_RECORD_ID}`);

/** Timestamps and references for Firestore, from the package's JSON. */
export const firestoreMakers = { timestamp: (s: number, ns: number) => new Timestamp(s, ns), reference: (path: string) => doc(db(), path) };

const encoded = (data: DocumentData): { [k: string]: Encoded } => {
  try {
    return encodeValue(data) as { [k: string]: Encoded };
  } catch {
    // A value the format cannot write (it cannot be in a Dreda package either): compared as JSON.
    return JSON.parse(JSON.stringify(data));
  }
};

const heldOf = (path: string, data: DocumentData): HeldDoc => {
  const parts = path.split('/');
  return { path, collection: parts.filter((_, i) => i % 2 === 0).join('/'), id: parts[parts.length - 1], parentId: parts.length > 2 ? parts[parts.length - 3] : null, encoded: encoded(data) };
};

/** The last import's record: an undoable one must be kept or undone before another starts. */
export interface ImportRecord {
  exportId: string;
  batchId: string;
  status: 'running' | 'done' | 'undone';
  undoable: boolean;
  counts: Record<string, number>;
  differences: { group: string; label: string; expected: string; got: string }[];
  /** Starter wallets and categories archived by the import. */
  archived: string[];
  /** Settings documents before the import merged Dreda's into them (encoded). */
  settingsBefore: Record<string, { [k: string]: Encoded } | null>;
  /** Dredda's own Unaccounted wallet, when Dreda's took its place (encoded). */
  unaccountedBefore: { [k: string]: Encoded } | null;
  /** Dredda's own exchange rates, where Dreda's took their place (encoded). */
  ratesBefore: Record<string, { [k: string]: Encoded }>;
  /** Dredda's own managed containers (Debt repayments), before Dreda's details went over them (encoded). */
  managedBefore: Record<string, { [k: string]: Encoded }>;
}

export async function readImportRecord(uid: string): Promise<ImportRecord | null> {
  const snap = await getDoc(recordRef(uid));
  return snap.exists() ? (snap.data() as ImportRecord) : null;
}

/** Every document in the format's collections (and the stats, when asked), from the server, as Firestore gives it. */
export async function readMoneyDocs(uid: string, withStats = false): Promise<{ path: string; data: DocumentData }[]> {
  const out: { path: string; data: DocumentData }[] = [];
  const all = async (q: Query<DocumentData>, prefix: string) => (await getDocsFromServer(q)).docs.map((d) => ({ path: `${prefix}/${d.id}`, data: d.data() }));
  const settings = TRANSFER_COLLECTIONS[0].docIds ?? [];
  for (const id of settings) {
    const snap = await getDocFromServer(pathRef(uid, `settings/${id}`));
    if (snap.exists()) out.push({ path: `settings/${id}`, data: snap.data() });
  }
  const tops = [...TRANSFER_COLLECTIONS.map((c) => c.collection), ...(withStats ? STATS_COLLECTIONS : [])];
  for (const c of tops) {
    if (c === 'settings' || c.includes('/')) continue;
    for (const d of await all(query(colRef(uid, c)), c)) {
      out.push(d);
      if (c === 'goals') out.push(...(await all(query(colRef(uid, `${d.path}/lineItems`)), `${d.path}/lineItems`)));
      if (c === 'debts') {
        out.push(...(await all(query(colRef(uid, `${d.path}/repayments`)), `${d.path}/repayments`)));
        out.push(...(await all(query(colRef(uid, `${d.path}/activity`)), `${d.path}/activity`)));
      }
    }
  }
  return out;
}

/** Full backup: every Dredda money collection, in the same zip format as Dreda's Move to Dredda. */
export async function fullBackup(uid: string, appVersion: string) {
  // The import records are about Undo on this account, not money: a backup brought in later must not write over the running import's own.
  const docs = (await readMoneyDocs(uid, true)).filter((d) => !d.path.startsWith(`migrations/${IMPORT_RECORD_ID}`));
  return buildTransfer({ docs, exportId: crypto.randomUUID(), exportedAt: new Date(), appVersion, fallbackTimeZone: DEFAULT_TIME_ZONE, dredda: true });
}

/** Every document Dredda holds in the format's collections, from the server, encoded like a Record. */
export async function readDreddaHolds(uid: string): Promise<DreddaHolds & { record: ImportRecord | null }> {
  const docs: HeldDoc[] = (await readMoneyDocs(uid)).map((d) => heldOf(d.path, d.data));
  const app = docs.find((d) => d.path === 'settings/app')?.encoded;
  const record = await readImportRecord(uid);
  return { timeZone: typeof app?.timezone === 'string' ? app.timezone : null, currency: typeof app?.defaultCurrency === 'string' ? app.defaultCurrency : null, docs, record };
}

/** The plan's records decoded for Firestore. */
export const decodeForFirestore = (pkg: TransferPackage) => decodeRows(pkg.rows, firestoreMakers);

/**
 * Writes the import record first (its batch lets the rules take older-shape
 * records and later delete them on Undo), then the plan in batches, the
 * archives last. Each ref is claimed on the device before its batch and the
 * claim dropped once the server has it, as every other ref write does.
 */
export async function bringIn(uid: string, pkg: TransferPackage, plan: WritePlan, batchId: string, held: DreddaHolds & { record: ImportRecord | null }, onProgress: (done: number, total: number) => void): Promise<void> {
  if (held.record?.undoable) throw new Error('Your last Dreda import can still be undone. Keep it or undo it first.');
  if (held.record) await setDoc(pathRef(uid, `migrations/${IMPORT_RECORD_ID}-${held.record.batchId}`), held.record);
  const before = (path: string) => held.docs.find((d) => d.path === path)?.encoded ?? null;
  const settingsBefore = Object.fromEntries(plan.writes.filter((w) => w.collection === 'settings').map((w) => [w.path, before(w.path)]));
  const replacesUnaccounted = plan.writes.some((w) => w.path === 'accounts/unjustified') && Boolean(before('accounts/unjustified'));
  const beforeOf = (of: (w: PlannedWrite) => boolean) => Object.fromEntries(plan.writes.flatMap((w) => (of(w) && before(w.path) ? [[w.path, before(w.path)!]] : [])));
  const ratesBefore = beforeOf((w) => REPLACED.has(w.collection));
  const managedBefore = beforeOf((w) => MANAGED.has(w.path));
  const record: ImportRecord & { startedAt: unknown; appVersion: string; timeZone: string } = {
    exportId: pkg.manifest.exportId,
    batchId,
    status: 'running',
    undoable: true,
    counts: plan.counts,
    differences: [],
    archived: plan.archive.map((a) => a.path),
    settingsBefore,
    unaccountedBefore: replacesUnaccounted ? before('accounts/unjustified') : null,
    ratesBefore,
    managedBefore,
    startedAt: serverTimestamp(),
    appVersion: pkg.manifest.appVersion,
    timeZone: pkg.manifest.timeZone,
  };
  await setDoc(recordRef(uid), record);

  const total = plan.writes.length + plan.archive.length;
  let done = 0;
  const batches = batchesOf<PlannedWrite | { archive: string }>([...plan.writes, ...plan.archive.map((a) => ({ archive: a.path }))]);
  for (const items of batches) {
    const batch = writeBatch(db());
    const claims: { path: string; ref: string }[] = [];
    for (const w of items) {
      if ('archive' in w) {
        batch.update(pathRef(uid, w.archive), { archived: true });
        continue;
      }
      if (w.collection === 'refs') {
        const ref = w.path.split('/')[1];
        const target = `users/${uid}/${String(w.data.path)}`;
        addClaim({ uid, kind: w.data.kind as RefKind, path: target, ref });
        claims.push({ path: target, ref });
      }
      if (w.merge) batch.set(pathRef(uid, w.path), w.data, { merge: true });
      else batch.set(pathRef(uid, w.path), w.data);
    }
    await batch.commit();
    for (const c of claims) dropClaim(c.path, c.ref);
    done += items.length;
    onProgress(done, total);
  }
  // Both apps' items sit in a merged basket: its figures count them all.
  const mine = new Set(plan.writes.map((w) => w.path));
  for (const path of Object.keys(managedBefore)) {
    if (path.startsWith('goals/') && held.docs.some((d) => d.path.startsWith(`${path}/lineItems/`) && !mine.has(d.path))) await recalcBucketTotals(uid, path.split('/')[1]);
  }
}

/**
 * stats/home and statsMonthly worked out again from the whole ledger, with
 * aggregation.ts's maths, and written over the stored ones.
 * A stored month with no entries left (its entries went with an Undo) goes back to 0.
 * statsBudgetProgress is legacy (the rules refuse writes): it is compared, not written.
 */
export async function rebuildStats(uid: string, timeZone?: string): Promise<void> {
  const held = await readDreddaHolds(uid);
  const zone = timeZone ?? held.timeZone ?? DEFAULT_TIME_ZONE;
  const s = rebuildStatsFrom(held.docs, zone, new Date());
  const stored = await getDocsFromServer(query(colRef(uid, 'statsMonthly')));
  for (const d of stored.docs) s.monthly[d.id] ??= { totalIncome: 0, totalExpense: 0, transactionCount: 0, perCategorySpend: {}, perCategoryCount: {} };
  const batch = writeBatch(db());
  batch.set(pathRef(uid, 'stats/home'), { ...s.home, lastUpdated: serverTimestamp() }, { merge: true });
  for (const [month, m] of Object.entries(s.monthly)) batch.set(pathRef(uid, `statsMonthly/${month}`), { ...m, lastUpdated: serverTimestamp() });
  await batch.commit();
}

/** Marks the run done with every difference; "kept" when the person chose to keep them. */
export async function finishImport(uid: string, proof: Proof, kept: boolean): Promise<void> {
  await updateDoc(recordRef(uid), {
    status: 'done',
    finishedAt: serverTimestamp(),
    differences: proof.differences.map(({ group, label, expected, got }) => ({ group, label, expected, got })),
    agreed: proof.ok,
    differencesKept: kept,
  });
}

/** "Keep this import": Undo is no longer possible (the rules' delete exception stops applying). */
export async function keepImport(uid: string): Promise<void> {
  await updateDoc(recordRef(uid), { undoable: false, keptAt: serverTimestamp() });
}

/** Entries added since the import that use something it brought in: Undo would leave them pointing at nothing. */
async function entriesOnImported(uid: string, batchId: string, paths: string[]): Promise<number> {
  const gone = new Set(paths);
  const uses = (d: DocumentData) =>
    [
      ['accounts', d.accountId],
      ['accounts', d.fromAccountId],
      ['accounts', d.toAccountId],
      ['categories', d.categoryId],
      ['debts', d.linkedDebtId],
      ['goals', d.bucketItem?.bucketId],
    ].some(([c, id]) => typeof id === 'string' && gone.has(`${c}/${id}`));
  const lists = await Promise.all(['transactions', 'transfers'].map((c) => getDocsFromServer(query(colRef(uid, c)))));
  return lists.flatMap((l) => l.docs).filter((d) => d.data().dredaImport !== batchId && uses(d.data())).length;
}

/** Every document of the batch, deepest first, then what it archived or replaced put back. */
export async function undoImport(uid: string, record: ImportRecord, onProgress?: (done: number) => void): Promise<void> {
  if (!record.undoable) throw new Error('This import was kept, so it can no longer be undone.');
  const batchId = record.batchId;
  const mine = (path: string) => getDocsFromServer(query(colRef(uid, path), where('dredaImport', '==', batchId)));
  const paths: string[] = [];
  const claimed: { path: string; ref: string }[] = [];
  const goals = await getDocsFromServer(query(colRef(uid, 'goals')));
  const debts = await getDocsFromServer(query(colRef(uid, 'debts')));
  for (const c of [...WRITE_ORDER].reverse()) {
    if (c === 'settings') continue;
    if (c === 'goals/lineItems') for (const g of goals.docs) (await mine(`goals/${g.id}/lineItems`)).docs.forEach((d) => paths.push(`goals/${g.id}/lineItems/${d.id}`));
    else if (c === 'debts/repayments' || c === 'debts/activity') for (const g of debts.docs) (await mine(`debts/${g.id}/${c.split('/')[1]}`)).docs.forEach((d) => paths.push(`debts/${g.id}/${c.split('/')[1]}/${d.id}`));
    else
      (await mine(c)).docs.forEach((d) => {
        paths.push(`${c}/${d.id}`);
        if (c === 'refs') claimed.push({ path: `users/${uid}/${String(d.data().path)}`, ref: d.id });
      });
  }
  // What Undo puts back is not gone: entries already on it are fine.
  const putBack = new Set([...Object.keys(record.managedBefore ?? {}), ...(record.unaccountedBefore ? ['accounts/unjustified'] : [])]);
  const added = await entriesOnImported(uid, batchId, paths.filter((p) => !putBack.has(p)));
  if (added > 0) throw new Error(`You have added ${added} ${added === 1 ? 'entry' : 'entries'} since the import that ${added === 1 ? 'uses' : 'use'} its wallets, categories, baskets or debts. Undo would leave ${added === 1 ? 'it' : 'them'} with no wallet. Delete ${added === 1 ? 'it' : 'them'} first, or keep the import.`);

  // Refs first, so a claim never points at a deleted record.
  const refs = paths.filter((p) => p.startsWith('refs/'));
  const rest = paths.filter((p) => !p.startsWith('refs/'));
  let done = 0;
  for (const group of [refs, rest]) {
    for (const items of batchesOf(group)) {
      const batch = writeBatch(db());
      for (const p of items) batch.delete(pathRef(uid, p));
      await batch.commit();
      done += items.length;
      onProgress?.(done);
    }
  }
  for (const c of claimed) dropClaim(c.path, c.ref);

  // A rate the daily update has written since is newer than both: it stays. A managed container is put back whole.
  const rates: [string, { [k: string]: Encoded }][] = [];
  for (const [p, data] of Object.entries({ ...record.ratesBefore, ...record.managedBefore })) if (!(await getDocFromServer(pathRef(uid, p))).exists()) rates.push([p, data]);

  const back = writeBatch(db());
  for (const [p, data] of rates) back.set(pathRef(uid, p), decodeValue(data, firestoreMakers) as DocumentData);
  for (const p of record.archived ?? []) back.update(pathRef(uid, p), { archived: false });
  for (const [p, data] of Object.entries(record.settingsBefore ?? {})) {
    if (data) back.set(pathRef(uid, p), decodeValue(data, firestoreMakers) as DocumentData);
    else back.delete(pathRef(uid, p));
  }
  if (record.unaccountedBefore) back.set(pathRef(uid, 'accounts/unjustified'), decodeValue(record.unaccountedBefore, firestoreMakers) as DocumentData);
  back.update(recordRef(uid), { status: 'undone', undoable: false, undoneAt: serverTimestamp() });
  await back.commit();
  await rebuildStats(uid);
}

/** Dredda's own data fixes, to record next to Dreda's (they joined no upgrade chain: scripts/migrations/ holds none). */
export const knownMigrationIds = () => Object.keys(KNOWN_MIGRATIONS);
