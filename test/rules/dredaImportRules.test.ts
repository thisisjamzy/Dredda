// firestore.rules: the Dreda import's exceptions, on the Firestore
// emulator (npm run test:rules; a demo- project, never a real one).
// Seeding goes through the emulator's REST API as "owner", which skips
// the rules; every check goes through the SDK as a signed-in user.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, deleteDoc, doc, getFirestore, setDoc, updateDoc, type Firestore } from 'firebase/firestore';

const PROJECT = 'demo-dredda';
const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const BASE = `http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;

type Plain = string | number | boolean | null | Plain[] | { [k: string]: Plain };
const value = (v: Plain): unknown => {
  if (v === null) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } };
};

async function seed(path: string, data: { [k: string]: Plain }) {
  const res = await fetch(`${BASE}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, value(v)])) }) });
  assert.ok(res.ok, `seed ${path}: ${res.status} ${await res.text()}`);
}

function as(user: string): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'test' }, `${user}-${Math.random()}`);
  const db = getFirestore(app);
  const [host, port] = HOST.split(':');
  connectFirestoreEmulator(db, host, Number(port), { mockUserToken: { user_id: user, sub: user } });
  return db;
}

const allowed = (p: Promise<unknown>) => p.then(() => true, () => false);
const U = 'users/alice';

before(async () => {
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await seed(U, { archived: false });
  await seed('users/bob', { archived: false });
  await seed(`${U}/migrations/00-dreda-import`, { batchId: 'b1', status: 'running', undoable: true });
  for (const [path, batch] of [
    ['accounts/a1', 'b1'],
    ['accounts/a2', null],
    ['accounts/a3', 'b0'],
    ['categories/c1', 'b1'],
    ['goals/g1', 'b1'],
    ['incomeLines/i1', 'b1'],
    ['savingsGoals/s1', 'b1'],
    ['allocations/al1', 'b1'],
    ['overspendJustifications/o1', 'b1'],
    ['plannedPayments/p1', 'b1'],
    ['budgetMonths/2026-11', 'b1'],
    ['paymentQueue/q1', 'b1'],
    ['migrations/baskets-v1', 'b1'],
    ['refs/WL-AAAAAA', 'b1'],
    ['categories/c2', 'b1'],
  ] as const)
    await seed(`${U}/${path}`, { name: 'x', ...(batch ? { dredaImport: batch } : {}), status: 'confirmed' });
});

test('Undo may delete every record of the running batch, and nothing else', async () => {
  const alice = as('alice');
  for (const path of ['accounts/a1', 'categories/c1', 'goals/g1', 'incomeLines/i1', 'savingsGoals/s1', 'allocations/al1', 'overspendJustifications/o1', 'plannedPayments/p1', 'budgetMonths/2026-11', 'paymentQueue/q1', 'migrations/baskets-v1', 'refs/WL-AAAAAA'])
    assert.equal(await allowed(deleteDoc(doc(alice, `${U}/${path}`))), true, path);
  assert.equal(await allowed(deleteDoc(doc(alice, `${U}/accounts/a2`))), false, 'no batch');
  assert.equal(await allowed(deleteDoc(doc(alice, `${U}/accounts/a3`))), false, 'another batch');
  assert.equal(await allowed(deleteDoc(doc(as('bob'), `${U}/categories/c2`))), false, 'another user');
  // Ordinary edits are untouched.
  assert.equal(await allowed(updateDoc(doc(alice, `${U}/categories/c2`), { name: 'Renamed' })), true, 'category edit');
  assert.equal(await allowed(updateDoc(doc(alice, `${U}/migrations/00-dreda-import`), { note: 'x' })), true, 'record edit');
});

test('the running import may create older-shape records outside the ledger, never in it', async () => {
  const alice = as('alice');
  assert.equal(await allowed(setDoc(doc(alice, `${U}/allocations/old`), { amount: 5000, month: '2026-11', dredaImport: 'b1' })), true);
  assert.equal(await allowed(setDoc(doc(alice, `${U}/allocations/old2`), { amount: 5000, month: '2026-11' })), false, 'not imported');
  assert.equal(await allowed(setDoc(doc(alice, `${U}/allocations/old3`), { amount: 5000, month: '2026-11', dredaImport: 'b9' })), false, 'another batch');
  assert.equal(await allowed(setDoc(doc(alice, `${U}/transactions/t0`), { amount: 0, direction: 'Outflow', accountId: 'a1', createdBy: 'alice', dredaImport: 'b1' })), false, 'ledger rules hold');
  assert.equal(await allowed(setDoc(doc(alice, `${U}/transactions/t1`), { amount: 500, direction: 'Outflow', accountId: 'a1', createdBy: 'alice', dredaImport: 'b1' })), true);
});

test('Keep this import: the exceptions stop, and undoable cannot go back to true', async () => {
  const alice = as('alice');
  await updateDoc(doc(alice, `${U}/migrations/00-dreda-import`), { status: 'done', undoable: false });
  assert.equal(await allowed(deleteDoc(doc(alice, `${U}/categories/c2`))), false, 'kept');
  assert.equal(await allowed(setDoc(doc(alice, `${U}/allocations/late`), { amount: 1, dredaImport: 'b1' })), false, 'not running');
  assert.equal(await allowed(updateDoc(doc(alice, `${U}/migrations/00-dreda-import`), { undoable: true })), false, 'stays kept');
  // A new import (a new batch) starts a new record.
  assert.equal(await allowed(setDoc(doc(alice, `${U}/migrations/00-dreda-import`), { batchId: 'b2', status: 'running', undoable: true })), true);
});
