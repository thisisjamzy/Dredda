// "Bring your Dreda data" from end to end, through the real Firestore code
// and firestore.rules, on the emulator (npm run test:rules; a demo- project,
// never a real one): bring in, prove, Undo, a large file, and an import that
// stops half way.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { initializeApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDocs, setDoc, Timestamp } from 'firebase/firestore';
import { getFirebaseFirestore } from '../../src/core/shared/config/firebaseClient';
import { bringIn, decodeForFirestore, finishImport, fullBackup, keepImport, readDreddaHolds, rebuildStats, undoImport } from '../../src/entities/Money/api/dredaTransferWrites';
import { ensureUserDoc } from '../../src/entities/Session/api/ensureUserDoc';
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
/** Each test starts with a new account, made by Dredda's own sign up (settings, exchange rates, Unaccounted), with a starter wallet and category and no entries. */
beforeEach(async () => {
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  const read = await readTransferPackage(new Uint8Array(readFileSync(join(__dirname, '..', 'fixtures', 'dreda-transfer-v1', 'dreda-transfer-2026-12-21.zip'))));
  assert.ok(read.ok);
  pkg = read.pkg;
  const wallet = pkg.rows.find((r) => r.collection === 'accounts' && r.id !== 'unjustified')!;
  const category = pkg.rows.find((r) => r.collection === 'categories')!;
  await ensureUserDoc({ uid: UID, email: 'alice@dredda.test', displayName: 'Alice' } as User);
  await setDoc(doc(getFirebaseFirestore(), 'users', UID, 'settings', 'app'), { theme: 'dark' }, { merge: true });
  await seed(`users/${UID}/accounts/starter`, { name: text(String(wallet.encoded.name)), archived: { booleanValue: false }, currentBalance: { integerValue: '0' } });
  await seed(`users/${UID}/categories/starter`, { name: text(String(category.encoded.name)), archived: { booleanValue: false }, transactionType: text(String(category.encoded.transactionType)) });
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
  assert.deepEqual(check.replaced, ['exchangeRates/USD']);
  assert.deepEqual(plan.archive.map((a) => a.path).sort(), ['accounts/starter', 'categories/starter']);
  // The one figure the fixture itself has wrong (docs/PORTING.md): an old budget rule's stored spending.
  assert.deepEqual(proof.differences.map((d) => d.label), ['2026-09 old budget rule br-1, spent']);
  const { record } = await readDreddaHolds(UID);
  assert.equal(record?.undoable, true);
  await undoImport(UID, record!);
  assert.deepEqual(await holds(), start);
  // The month figures of Dreda's months go back to 0 too.
  const months = await getDocs(collection(getFirebaseFirestore(), 'users', UID, 'statsMonthly'));
  assert.ok(months.size > 0);
  for (const m of months.docs) assert.deepEqual([m.data().totalIncome, m.data().totalExpense, m.data().transactionCount], [0, 0, 0], m.id);
});

test('Debt repayments, which both apps make under one ID, becomes one and comes apart again on Undo', async () => {
  // Dredda's own, with an item and an entry in it.
  const str = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, text(v)]));
  await seed(`users/${UID}/categories/debt-repayments`, { ...str({ name: 'Debt repayments', transactionType: 'Expense', ref: 'CT-MINE22' }), archived: { booleanValue: false } });
  await seed(`users/${UID}/goals/debt-repayments`, { ...str({ name: 'Debt repayments', type: 'Expense', managed: 'debt_repayments', ref: 'BK-MINE22', onlyDredda: 'kept' }), totalAmount: { integerValue: '700' }, lineItemCount: { integerValue: '1' } });
  await seed(`users/${UID}/goals/debt-repayments/lineItems/debt_mine_1`, { ...str({ name: 'Mine', goalId: 'debt-repayments', categoryId: 'debt-repayments' }), amount: { integerValue: '700' } });
  await seed(`users/${UID}/accounts/mine`, { ...str({ name: 'My own', currency: 'XAF' }), currentBalance: { integerValue: '-700' } });
  await seed(`users/${UID}/transactions/paid`, { ...str({ direction: 'Outflow', type: 'Expense', accountId: 'mine', categoryId: 'debt-repayments', createdBy: UID }), amount: { integerValue: '700' }, date: { timestampValue: '2026-12-01T09:00:00Z' } });
  const start = await holds();

  const docs = decodeForFirestore(pkg).map((d) => ({ path: d.path, data: d.data }));
  docs.push(
    { path: 'categories/debt-repayments', data: { name: 'Debt repayments', transactionType: 'Expense', ref: 'CT-DREDA2', archived: false } },
    { path: 'goals/debt-repayments', data: { name: 'Debt repayments', type: 'Expense', managed: 'debt_repayments', ref: 'BK-DREDA2', totalAmount: 25000, lineItemCount: 1 } },
    { path: 'goals/debt-repayments/lineItems/debt_aunt_1', data: { name: 'Aunt', goalId: 'debt-repayments', categoryId: 'debt-repayments', amount: 25000 } },
  );
  const read = await readTransferPackage((await buildTransfer({ docs, exportId: 'managed', exportedAt: new Date('2026-12-21T12:00:00Z'), appVersion: 'test' })).zip);
  assert.ok(read.ok);
  const { check, proof } = await importIt(read.pkg, 'b1');
  assert.deepEqual(check.managed, [
    { path: 'categories/debt-repayments', name: 'Debt repayments', items: 1, entries: 1 },
    { path: 'goals/debt-repayments', name: 'Debt repayments', items: 1, entries: 0 },
  ]);
  assert.deepEqual(proof.differences.filter((d) => d.group !== 'stats'), []);
  const after = await readDreddaHolds(UID);
  const basket = after.docs.find((d) => d.path === 'goals/debt-repayments')!.encoded;
  assert.deepEqual([basket.ref, basket.onlyDredda, basket.totalAmount, basket.lineItemCount], ['BK-DREDA2', 'kept', 25700, 2]);
  // Checking the same file again finds everything in place.
  assert.deepEqual([checkImport(read.pkg, after, DEFAULTS).blockers, checkImport(read.pkg, after, DEFAULTS).managed], [[], []]);
  await undoImport(UID, after.record!);
  assert.deepEqual(await holds(), start);
});

test('Undo waits while an entry added since uses an imported wallet, and touches nothing', async () => {
  await importIt(pkg, 'b1');
  const { record } = await readDreddaHolds(UID);
  const before = await holds();
  await seed(`users/${UID}/transactions/mine`, { amount: { integerValue: '500' }, direction: text('Outflow'), accountId: text('momo'), createdBy: text(UID) });
  await assert.rejects(undoImport(UID, record!), /You have added 1 entry since the import/);
  assert.deepEqual((await holds()).filter(([path]) => path !== 'transactions/mine'), before);
});

test('a Full backup leaves out the import record, so it can be brought in again', async () => {
  await importIt(pkg, 'b1');
  await keepImport(UID);
  const read = await readTransferPackage((await fullBackup(UID, 'test')).zip);
  assert.ok(read.ok);
  assert.ok(!read.pkg.rows.some((r) => r.path.startsWith('migrations/00-dreda-import')));
  // On the same account every record is already there.
  const check = checkImport(read.pkg, await readDreddaHolds(UID), DEFAULTS);
  assert.deepEqual(check.blockers, []);
  assert.equal(check.skip.length, read.pkg.rows.length);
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
