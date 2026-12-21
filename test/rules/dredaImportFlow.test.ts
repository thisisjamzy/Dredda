// "Bring your Dreda data" from end to end, through the real Firestore code
// and firestore.rules, on the emulator (npm run test:rules; a demo- project,
// never a real one): bring in, prove, Undo, a large file, and an import that
// stops half way.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, Timestamp } from 'firebase/firestore';
import { getFirebaseFirestore } from '../../src/core/shared/config/firebaseClient';
import { bringIn, decodeForFirestore, finishImport, keepImport, readDreddaHolds, rebuildStats, undoImport } from '../../src/entities/Money/api/dredaTransferWrites';
import { buildTransfer, checkImport, planWrites, proveImport, readTransferPackage, type TransferPackage } from '../../src/entities/Money/model/dredaTransfer';

const PROJECT = 'demo-dredda-flow';
const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const DOCS = `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;
const UID = 'alice';
const DEFAULTS = { timeZone: 'Africa/Douala' };

const text = (s: string) => ({ stringValue: s });
const seed = async (path: string, fields: Record<string, unknown>) => {
  const res = await fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  assert.ok(res.ok, `seed ${path}: ${res.status}`);
};

before(() => {
  initializeApp({ projectId: PROJECT, apiKey: 'test' });
  const [host, port] = HOST.split(':');
  connectFirestoreEmulator(getFirebaseFirestore(), host, Number(port), { mockUserToken: { user_id: UID, sub: UID } });
});

let pkg: TransferPackage;
/** Each test starts with a new account: the starter wallet and category, and no entries. */
beforeEach(async () => {
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  const read = await readTransferPackage(new Uint8Array(readFileSync(join(__dirname, '..', 'fixtures', 'dreda-transfer-v1', 'dreda-transfer-2026-12-21.zip'))));
  assert.ok(read.ok);
  pkg = read.pkg;
  const wallet = pkg.rows.find((r) => r.collection === 'accounts' && r.id !== 'unjustified')!;
  const category = pkg.rows.find((r) => r.collection === 'categories')!;
  await seed(`users/${UID}`, { archived: { booleanValue: false } });
  await seed(`users/${UID}/accounts/starter`, { name: text(String(wallet.encoded.name)), archived: { booleanValue: false }, currentBalance: { integerValue: '0' } });
  await seed(`users/${UID}/categories/starter`, { name: text(String(category.encoded.name)), archived: { booleanValue: false }, transactionType: text(String(category.encoded.transactionType)) });
  await seed(`users/${UID}/accounts/unjustified`, { name: text('Unaccounted'), currentBalance: { integerValue: '0' } });
  await seed(`users/${UID}/settings/app`, { theme: text('dark') });
});

const holds = async () => (await readDreddaHolds(UID)).docs.filter((d) => !d.path.startsWith('migrations/00-dreda-import')).map((d) => [d.path, d.encoded]);

async function importIt(p: TransferPackage, batchId: string, onProgress: (done: number, total: number) => void = () => {}) {
  const held = await readDreddaHolds(UID);
  const check = checkImport(p, held, DEFAULTS);
  assert.deepEqual(check.blockers, []);
  const plan = planWrites(decodeForFirestore(p), check, UID, batchId);
  await bringIn(UID, p, plan, batchId, held, onProgress);
  await rebuildStats(UID, p.manifest.timeZone);
  const proof = proveImport({ manifest: p.manifest, rows: p.rows, after: (await readDreddaHolds(UID)).docs, now: new Date('2026-12-21T12:00:00Z') });
  await finishImport(UID, proof, false);
  return { check, plan, proof };
}

test('the golden package: brought in, proved, then undone to exactly what was there', async () => {
  const start = await holds();
  const { check, plan, proof } = await importIt(pkg, 'b1');
  assert.equal(check.mergeUnaccounted, true);
  assert.deepEqual(plan.archive.map((a) => a.path).sort(), ['accounts/starter', 'categories/starter']);
  // The one figure the fixture itself has wrong (docs/PORTING.md): an old budget rule's stored spending.
  assert.deepEqual(proof.differences.map((d) => d.label), ['2026-09 old budget rule br-1, spent']);
  const { record } = await readDreddaHolds(UID);
  assert.equal(record?.undoable, true);
  await undoImport(UID, record!);
  assert.deepEqual(await holds(), start);
});

test('Keep this import: Undo is refused afterwards, and the records stay', async () => {
  await importIt(pkg, 'b1');
  await keepImport(UID);
  const { record, docs } = await readDreddaHolds(UID);
  await assert.rejects(undoImport(UID, record!));
  assert.ok(docs.some((d) => d.collection === 'transactions'));
});

test('an import that stops half way is found again after a reload, undone, and can start over', async () => {
  const start = await holds();
  const big = await large(900);
  await assert.rejects(
    importIt(big, 'b1', (done) => {
      if (done >= 800) throw new Error('offline');
    }),
  );
  const { record } = await readDreddaHolds(UID);
  assert.equal(record?.status, 'running');
  assert.equal(record?.undoable, true);
  await undoImport(UID, record!);
  assert.deepEqual(await holds(), start);
  const { proof } = await importIt(big, 'b2');
  assert.deepEqual(proof.differences.filter((d) => d.group !== 'stats'), []);
});

test('a large file: thousands of entries, and hundreds in an older shape, in and out again', async () => {
  const start = await holds();
  const { plan, proof } = await importIt(await large(3000), 'b1');
  assert.ok(plan.writes.length > 3500);
  assert.deepEqual(proof.differences.filter((d) => d.group !== 'stats'), []);
  await undoImport(UID, (await readDreddaHolds(UID)).record!);
  assert.deepEqual(await holds(), start);
});

/** The golden records with many more entries, and budget moves from before `months` was a list. */
async function large(n: number): Promise<TransferPackage> {
  const docs = decodeForFirestore(pkg).map((d) => ({ path: d.path, data: d.data }));
  const wallet = docs.find((d) => d.path.startsWith('accounts/') && d.path !== 'accounts/unjustified')!;
  wallet.data = { ...wallet.data, currentBalance: Number(wallet.data.currentBalance) - n };
  const accountId = wallet.path.split('/')[1];
  for (let i = 0; i < n; i++) docs.push({ path: `transactions/many-${i}`, data: { amount: 1, direction: 'Outflow', signedAmount: -1, type: 'Expense', accountId, date: Timestamp.fromMillis(Date.UTC(2026, i % 12, 1 + (i % 27), 9)), createdBy: 'dreda-user' } });
  for (let i = 0; i < 600; i++) docs.push({ path: `allocations/many-${i}`, data: { amount: 5, month: '2026-11' } });
  const built = await buildTransfer({ docs, exportId: 'large', exportedAt: new Date('2026-12-21T12:00:00Z'), appVersion: 'test' });
  const read = await readTransferPackage(built.zip);
  assert.ok(read.ok, read.ok ? '' : read.problem);
  return read.pkg;
}
