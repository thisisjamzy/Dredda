'use client';

// Filling a ledger from somewhere else: the old records of this account
// (once, ledger kit L8), an older backup, or a backup of a ledger. All three
// work the same way: everything is worked out and checked first, then
// written to a new ledger nobody can open, read back from the server,
// compared, and only then opened. Nothing that was there before is changed.

import { collection, doc, getDoc, getDocsFromServer, query, serverTimestamp, setDoc, Timestamp, updateDoc, waitForPendingWrites, type DocumentData } from 'firebase/firestore';
import { clearMoving, notTheSame, openMoved, readMoving, Refused, writeMoving, type Filling } from '@/src/core/ledger/store';
import { oldRecords, convert, prove, reportOf, settle, type Assumed, type Converted, type MoveAnswers, type MoveReportText, type OldRecords, type Question } from '@/src/core/ledger/move';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { DEFAULT_TIME_ZONE } from '@/src/core/viewmodels/transactionTime';
import { buildTransfer, decodeRows, readTransferPackage, STATS_COLLECTIONS, TRANSFER_COLLECTIONS } from '../model/dredaTransfer';
import { makeLedgerBackup, readLedgerBackup, type PersonRecords } from '../model/ledgerBackup';

const db = () => getFirebaseFirestore();
const colRef = (uid: string, path: string) => collection(db(), 'users', uid, ...path.split('/'));
const makers = { timestamp: (s: number, ns: number) => new Timestamp(s, ns), reference: (path: string) => path };

// ---- what is there now

const DREDA_IMPORT_LOG = 'migrations/00-dreda-import';

/** What this device kept while offline goes up first, then the old records close (notMoved in firestore.rules), so nothing is saved there after they are read. */
async function closeOld(uid: string): Promise<void> {
  const sent = await Promise.race([waitForPendingWrites(db()).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 30_000))]);
  if (!sent) throw new Refused('Some of what you recorded is still on its way. Stay connected and try again.');
  await updateDoc(doc(db(), 'users', uid), { movingSince: serverTimestamp() });
}

/** Every old money record of this account, from the server. */
async function readOld(uid: string, onPart: (share: number) => void = () => {}): Promise<{ path: string; data: DocumentData }[]> {
  const out: { path: string; data: DocumentData }[] = [];
  const all = async (path: string) => (await getDocsFromServer(query(colRef(uid, path)))).docs.map((d) => ({ path: `${path}/${d.id}`, data: d.data() }));
  const wanted = new Set(TRANSFER_COLLECTIONS[0].docIds ?? []);
  out.push(...(await all('settings')).filter((d) => wanted.has(d.path.split('/')[1])));
  const lists = [...TRANSFER_COLLECTIONS.map((x) => x.collection), ...STATS_COLLECTIONS];
  for (const [n, c] of lists.entries()) {
    onPart(n / lists.length);
    if (c === 'settings' || c.includes('/')) continue;
    for (const d of await all(c)) {
      // The log of bringing Dreda data across, with its own copies of what it replaced. It holds no record of its own, and the old backup left it out too.
      if (d.path.startsWith(DREDA_IMPORT_LOG)) continue;
      out.push(d);
      if (c === 'goals') out.push(...(await all(`${d.path}/lineItems`)));
      if (c === 'debts') out.push(...(await all(`${d.path}/repayments`)), ...(await all(`${d.path}/activity`)));
    }
  }
  return out;
}

export interface FileMade {
  name: string;
  bytes: Uint8Array;
  records: number;
}

/** The backup made before the move, in the format the old app wrote. It is also what the move reads, so it is known to be whole. */
async function oldBackup(uid: string, appVersion: string, onPart?: (share: number) => void): Promise<FileMade & { empty: boolean }> {
  const docs = await readOld(uid, onPart);
  const b = await buildTransfer({ docs, exportId: crypto.randomUUID(), exportedAt: new Date(), appVersion, fallbackTimeZone: DEFAULT_TIME_ZONE, dredda: true });
  const has = (c: string) => docs.some((d) => d.path.startsWith(`${c}/`) && d.path !== 'accounts/unjustified');
  return { name: b.fileName, bytes: b.zip, records: b.manifest.files.reduce((n, f) => n + f.count, 0), empty: !['accounts', 'transactions', 'transfers', 'goals', 'debts', 'investments', 'incomeLines'].some(has) };
}

// ---- getting ready

export interface Prepared {
  what: 'account' | 'old-backup' | 'ledger-backup';
  exportedAt: string;
  filling: Filling;
  /** What the figures were, to prove them again once they are saved. null: a ledger's own backup, compared record by record. */
  old: { records: OldRecords; moved: Converted; now: Date } | null;
  person: PersonRecords | null;
  report: MoveReportText | null;
  questions: Question[];
  /** What was settled without asking, when nobody is asked. */
  assumed: Assumed[];
  /** Differences with no reason, in words. */
  failures: string[];
  ready: boolean;
}

function fromOld(what: 'account' | 'old-backup', zip: { exportId: string; exportedAt: string; rows: Parameters<typeof decodeRows>[0] }, answers: MoveAnswers, who: { uid: string; name: string }, ask = true): Prepared {
  const records = oldRecords(decodeRows(zip.rows, makers));
  const now = new Date(zip.exportedAt);
  const ctx = { ledgerId: crypto.randomUUID(), uid: who.uid, name: who.name || 'Me', now: Timestamp.fromDate(now), batchId: `move-${zip.exportId}` };
  const asked = () => {
    const moved = convert(records, answers, ctx);
    return { moved, proof: prove(records, moved, now), assumed: [] };
  };
  const { moved, proof, assumed } = ask ? asked() : settle(records, answers, ctx, now);
  const report = reportOf(moved, proof, zip.exportedAt);
  const { person: _person, ...filling } = moved.ledger;
  return { what, exportedAt: zip.exportedAt, filling, old: { records, moved, now }, person: null, report, questions: moved.questions, assumed, failures: proof.failures.map((f) => `${f.group}: ${f.label}. Today ${f.today}, after the move ${f.ledger}.`), ready: report.ready };
}

/** A file to bring in: a ledger's backup, or an older zip. */
export async function prepareFile(bytes: Uint8Array, answers: MoveAnswers, who: { uid: string; name: string }): Promise<Prepared | { problem: string }> {
  const ledger = await readLedgerBackup(bytes, makers);
  if (ledger && !ledger.ok) return { problem: ledger.problem };
  if (ledger?.ok) {
    const { backup } = ledger;
    const batchId = `restore-${crypto.randomUUID()}`;
    const me = backup.ledger.ledger.members[who.uid] ?? Object.values(backup.ledger.ledger.members).find((m) => m.role === 'owner');
    const own = { ...backup.ledger.ledger, id: crypto.randomUUID(), status: 'moving' as const, batchId, createdBy: who.uid, members: { [who.uid]: { role: 'owner' as const, name: me?.name ?? (who.name || 'Me') } }, memberIds: [who.uid] };
    return { what: 'ledger-backup', exportedAt: backup.manifest.exportedAt, filling: { ...backup.ledger, ledger: own }, old: null, person: backup.person, report: null, questions: [], assumed: [], failures: [], ready: true };
  }
  const read = await readTransferPackage(bytes);
  if (!read.ok) return { problem: read.problem };
  return fromOld('old-backup', { ...read.pkg.manifest, rows: read.pkg.rows }, answers, who);
}

/** This account's own old records, read, backed up and worked out. Nothing is written, and nobody is asked. */
export async function prepareAccount(uid: string, name: string, appVersion: string, onPart?: (share: number) => void): Promise<{ backup: FileMade; empty: boolean; work: (answers: MoveAnswers) => Prepared }> {
  await closeOld(uid);
  const { empty, ...backup } = await oldBackup(uid, appVersion, onPart);
  const read = await readTransferPackage(backup.bytes);
  if (!read.ok) throw new Error(read.problem);
  const { manifest, rows } = read.pkg;
  return { backup, empty, work: (answers) => fromOld('account', { ...manifest, rows }, answers, { uid, name }, false) };
}

// ---- doing it

export type MoveStage = 'clearing' | 'writing' | 'reading' | 'proving' | 'opening';

/** Writes, reads back, proves and opens. Throws, with nothing opened, when anything is not exactly right. */
export async function fillLedger(uid: string, p: Prepared, from: string | null, onStage: (stage: MoveStage, done: number, total: number) => void): Promise<void> {
  if (!p.ready) throw new Refused('There are questions to answer first.');
  onStage('clearing', 0, 0);
  await clearMoving(db(), uid, (n) => onStage('clearing', n, 0));
  await writeMoving(db(), p.filling, (done, total) => onStage('writing', done, total));
  onStage('reading', 0, 0);
  const held = await readMoving(db(), p.filling.ledger);
  onStage('proving', 0, 0);
  const wrong = notTheSame(p.filling, held);
  if (wrong.length) throw new Refused(`${wrong.length} ${wrong.length === 1 ? 'record' : 'records'} did not arrive as sent, so nothing was opened. Your records are as they were. Try again.`);
  if (p.old) {
    const again = prove(p.old.records, { ...p.old.moved, ledger: { ...p.old.moved.ledger, ...held } }, p.old.now);
    if (again.failures.length) throw new Refused(`The figures did not match once saved (${again.failures[0].label}), so nothing was opened. Your records are as they were.`);
  }
  onStage('opening', 0, 0);
  if (p.person) await restorePerson(uid, p.person);
  // Read in Settings, Unexplained money. Saved first: once the ledger opens, this page is gone.
  if (p.assumed.length) await setDoc(doc(db(), 'users', uid, 'settings', MOVE_NOTES), { at: Timestamp.now(), assumed: p.assumed.slice(0, 500) });
  await openMoved(db(), uid, p.filling.ledger.id, from);
}

const MOVE_NOTES = 'moveNotes';

/** What the move settled by itself, until the person says it is fine. */
export async function moveNotes(uid: string): Promise<Assumed[]> {
  const d = (await getDoc(doc(db(), 'users', uid, 'settings', MOVE_NOTES))).data();
  return d && !d.seenAt && Array.isArray(d.assumed) ? (d.assumed as Assumed[]) : [];
}
export const closeMoveNotes = (uid: string): Promise<void> => setDoc(doc(db(), 'users', uid, 'settings', MOVE_NOTES), { seenAt: Timestamp.now() }, { merge: true });

/** Settings and saved lists go over what is there. Check-ins and requests are only added. */
async function restorePerson(uid: string, person: PersonRecords): Promise<void> {
  for (const [id, data] of Object.entries(person.settings)) await setDoc(doc(db(), 'users', uid, 'settings', id), data, { merge: true });
  for (const kind of ['checkins', 'featureRequests'] as const) {
    const there = new Set((await getDocsFromServer(colRef(uid, kind))).docs.map((d) => d.id));
    // A request the team has moved on cannot be sent again as it was: it stays in the backup.
    for (const [id, data] of Object.entries(person[kind])) if (!there.has(id) && (kind === 'checkins' || data.status === 'received')) await setDoc(doc(db(), 'users', uid, kind, id), data);
  }
}

/** Everything this ledger holds and the person's own records, in one file. The PIN is never read. */
export async function ledgerBackup(uid: string, ledger: Filling['ledger'], appVersion: string): Promise<FileMade> {
  const held = await readMoving(db(), ledger);
  const byId = async (path: string) => Object.fromEntries((await getDocsFromServer(colRef(uid, path))).docs.map((d) => [d.id, d.data()]));
  const [settings, checkins, featureRequests] = await Promise.all([byId('settings'), byId('checkins'), byId('featureRequests')]);
  const b = await makeLedgerBackup(held, { settings, checkins, featureRequests }, { exportId: crypto.randomUUID(), exportedAt: new Date(), appVersion });
  return { name: b.name, bytes: b.bytes, records: b.manifest.files.reduce((n, f) => n + f.count, 0) };
}
