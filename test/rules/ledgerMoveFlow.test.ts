// The whole move, on the emulator, through the real code and rules (ledger
// kit L8.5): read the old records, back them up, convert, write, read back,
// prove, open. Then what can go wrong on the day.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { collection, doc, getDoc, getDocs, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { ledgersOf, Refused } from '../../src/core/ledger/store';
import { getFirebaseFirestore } from '../../src/core/shared/config/firebaseClient';
import { closeMoveNotes, fillLedger, ledgerBackup, moveNotes, prepareAccount, prepareFile, type Prepared } from '../../src/entities/Money/api/moveWrites';
import { saveEntry } from '../../src/entities/Money/api/entryWrites';
import { createWallet } from '../../src/entities/Money/api/walletWrites';
import { emptyEntry } from '../../src/entities/Money/model/entry';
import { openLedger } from '../../src/core/ledger/client/current';
import { NOW, Old } from '../fixtures/oldRecordsKit';
import { book, close, CTX, held, ledgerId, newPerson, olderPerson, open, seed, start, UID } from './ledgerApp';

process.env.TZ = 'Africa/Douala';
const db = () => getFirebaseFirestore();

/** Ama's old account: wallets, a basket with two lines, a debt, a move and a balance check. */
function old(): Old {
  const o = new Old();
  o.add('settings/app', { defaultCurrency: 'XAF', displayCurrency: 'XAF', timezone: 'Africa/Douala', householdName: 'Home' });
  o.wallet('cash', 100000).wallet('momo', 20000, { type: 'Mobile Money' });
  o.basket('bills', 'Expense').item('bills/power', 20000, '2026-10-05', { recurrence: { frequency: 'Monthly', interval: 1 } });
  o.tx('p1', 'out', '2026-10-05', 20000, { item: 'bills/power' }).tx('p2', 'out', '2026-11-06', 19000, { item: 'bills/power' });
  o.tx('food', 'out', '2026-11-08', 3000).transfer('m1', 'cash', 'momo', '2026-11-10', 5000, { charges: 100 });
  for (let n = 0; n < 300; n++) o.tx(`small${n}`, 'out', '2026-12-10', 10);
  return o;
}
async function seedOld(o: Old) {
  for (let n = 0; n < o.docs.length; n += 50) await Promise.all(o.docs.slice(n, n + 50).map((d) => seed(`users/${UID}/${d.path}`, d.data)));
}
const noStage = () => {};
const oldDocs = async () => {
  const out: Record<string, unknown> = {};
  for (const c of ['accounts', 'transactions', 'transfers', 'goals', 'goals/bills/lineItems']) for (const d of (await getDocs(collection(db(), 'users', UID, ...c.split('/')))).docs) out[d.ref.path] = d.data();
  return out;
};
const moving = async () => (await ledgersOf(db(), UID)).map((l) => l.status).sort();

before(() => start('move'));
beforeEach(olderPerson);
after(close);

test('the whole move: backed up, converted, proved twice, opened; the old records are as they were', async () => {
  await seedOld(old());
  const before = await oldDocs();
  const { backup, empty, work } = await prepareAccount(UID, 'Ama', '1.0.0');
  assert.equal(empty, false);
  assert.ok(backup.bytes.length > 1000 && backup.records > 300);
  const p = work({});
  assert.deepEqual(p.failures, []);
  assert.ok(p.ready);
  const stages: string[] = [];
  await fillLedger(UID, p, null, (s, done, total) => stages.at(-1) !== `${s}` && (stages.push(s), total && assert.ok(done <= total)));
  assert.deepEqual([...new Set(stages)], ['clearing', 'writing', 'reading', 'proving', 'opening']);
  await open();
  assert.equal(held('cash'), 100000 - 20000 - 19000 - 3000 - 5100 - 3000);
  assert.equal(held('momo'), 25000);
  assert.equal(openLedger().ledger.status, 'active');
  assert.deepEqual(await oldDocs(), before);

  // And it works from there.
  await saveEntry(UID, { ...emptyEntry(new Date(), 'expense'), amount: '500', fromId: 'momo', notPlanned: true, note: 'Bread' }, { wallets: [], items: [], categories: [], goals: [], debts: [] }, null, CTX);
  assert.equal(held('momo'), 24500);
});

test('the old app goes on saving until its owner moves, and never after', async () => {
  await seedOld(old());
  const ref = doc(db(), 'users', UID, 'accounts', 'cash');
  const save = () => updateDoc(ref, { note: `${Math.random()}` });
  await save();
  const { work } = await prepareAccount(UID, 'Ama', '1.0.0');
  // Once its records are being read, nothing more goes there.
  await assert.rejects(save(), { code: 'permission-denied' });
  await assert.rejects(setDoc(doc(db(), 'users', UID, 'goals', 'bills', 'lineItems', 'late'), { name: 'x' }), { code: 'permission-denied' });
  await fillLedger(UID, work({}), null, noStage);
  await open();
  await assert.rejects(save(), { code: 'permission-denied' });
  await assert.rejects(setDoc(doc(db(), 'users', UID, 'transactions', 'late'), { amount: 5 }), { code: 'permission-denied' });
  assert.ok((await getDoc(ref)).exists());
});

test('a move that died opens the old records again after ten minutes, and nobody else can say when it started', async () => {
  await seedOld(old());
  const me = doc(db(), 'users', UID);
  await assert.rejects(updateDoc(me, { movingSince: Timestamp.fromMillis(Date.now() - 11 * 60_000) }), { code: 'permission-denied' });
  await seed(`users/${UID}`, { email: 'a@b.c', name: 'Ama', archived: false, movingSince: Timestamp.fromMillis(Date.now() - 9 * 60_000) });
  await assert.rejects(updateDoc(doc(db(), 'users', UID, 'accounts', 'cash'), { note: 'a' }), { code: 'permission-denied' });
  await seed(`users/${UID}`, { email: 'a@b.c', name: 'Ama', archived: false, movingSince: Timestamp.fromMillis(Date.now() - 11 * 60_000) });
  await updateDoc(doc(db(), 'users', UID, 'accounts', 'cash'), { note: 'b' });
});

test('an account that once brought its Dreda data: the log of that is passed over, not read as a record', async () => {
  await seedOld(old());
  const log = { batchId: 'b', status: 'done', undoable: false, ratesBefore: { 'exchangeRates/EUR': { rate: 655, updatedAt: { $ts: '2026-12-01T00:00:00.000Z' } } } };
  await seed(`users/${UID}/migrations/00-dreda-import`, log);
  await seed(`users/${UID}/migrations/00-dreda-import-b`, log);
  const p = (await prepareAccount(UID, 'Ama', '1.0.0')).work({});
  assert.ok(p.ready);
  await fillLedger(UID, p, null, noStage);
  await open();
  assert.equal(held('momo'), 25000);
});

test('stopped half way: nothing opens, and the next try clears it and finishes', async () => {
  await seedOld(old());
  const { work } = await prepareAccount(UID, 'Ama', '1.0.0');
  await assert.rejects(
    fillLedger(UID, work({}), null, (s, done) => {
      if (s === 'writing' && done > 0) throw new Error('The phone died');
    }),
    /The phone died/,
  );
  assert.equal(await ledgerId(), null);
  assert.deepEqual(await moving(), ['moving']);
  await fillLedger(UID, work({}), null, noStage);
  await open();
  assert.equal(held('momo'), 25000);
  const left = (await ledgersOf(db(), UID)).find((l) => l.status === 'moving')!;
  assert.equal((await getDocs(collection(db(), 'ledgers', left.id, 'entries'))).size, 0);
});

test('a record that did not arrive as sent: nothing opens', async () => {
  await seedOld(old());
  const { work } = await prepareAccount(UID, 'Ama', '1.0.0');
  const p = work({});
  await assert.rejects(
    fillLedger(UID, p, null, (s) => {
      // Something else writes to it, just before it is read back.
      if (s === 'reading') void updateDoc(doc(db(), 'ledgers', p.filling.ledger.id, 'wallets', 'cash'), { balance: 7 });
    }),
    (e: Error) => e instanceof Refused && /did not arrive as sent/.test(e.message),
  );
  assert.equal(await ledgerId(), null);
});

test('figures that do not match stop it before anything is written', async () => {
  const o = old();
  (o.get('accounts/cash') as { currentBalance: number }).currentBalance += 250;
  await seedOld(o);
  const { work } = await prepareAccount(UID, 'Ama', '1.0.0');
  const p = work({});
  assert.equal(p.ready, false);
  assert.equal(p.failures.length, 1);
  assert.match(p.failures[0], /cash/);
  await assert.rejects(fillLedger(UID, p, null, noStage), Refused);
  assert.deepEqual(await moving(), []);
});

test('nobody is asked: what was open is settled, opened, and listed until the person has looked', async () => {
  const o = old().wallet('unjustified', 0, { type: 'System', isSystemWallet: true });
  o.check('c1', '2026-12-20', { cash: -5000 }).tx('lost', 'out', '2026-12-11', 2000, { accountId: 'unjustified' });
  await seedOld(o);
  const { work } = await prepareAccount(UID, 'Ama', '1.0.0');
  const p = work({});
  assert.ok(p.ready, [...p.failures, ...p.questions.map((q) => q.words)].join());
  await fillLedger(UID, p, null, noStage);
  await open();
  assert.equal(book().active.find((e) => e.id === 'lost')!.fromWalletId, 'cash');
  assert.deepEqual((await moveNotes(UID)).map((n) => n.entryId), ['lost']);
  await closeMoveNotes(UID);
  assert.deepEqual(await moveNotes(UID), []);
});

test('two phones moving at once: one opens, the other is told', async () => {
  await seedOld(old());
  const { work } = await prepareAccount(UID, 'Ama', '1.0.0');
  await fillLedger(UID, work({}), null, noStage);
  const first = await ledgerId();
  await assert.rejects(fillLedger(UID, work({}), null, noStage), (e: Error) => e instanceof Refused && /another device/.test(e.message));
  assert.equal(await ledgerId(), first);
});

test('an account with nothing in it is simply set up', async () => {
  await seed(`users/${UID}/settings/app`, { defaultCurrency: 'XAF', timezone: 'Africa/Douala' });
  await seed(`users/${UID}/accounts/unjustified`, { name: 'Unjustified', type: 'System', currency: 'XAF', currentBalance: 0, startingBalance: 0, isSystemWallet: true, archived: false, notes: '' });
  const { empty, work } = await prepareAccount(UID, 'Ama', '1.0.0');
  assert.equal(empty, true);
  const p = work({});
  assert.ok(p.ready, p.failures.join());
  await fillLedger(UID, p, null, noStage);
  await open();
  assert.equal(book().wallets.length, 0);
});

test('a full backup of a ledger, brought into an empty account, is the same record by record', async () => {
  await newPerson();
  const w = await createWallet(UID, { name: 'Cash', shortName: '', type: 'Cash', startingBalance: 9000, use: null, tone: 'red', blocked: false, currency: 'XAF' } as never);
  await saveEntry(UID, { ...emptyEntry(new Date(), 'expense'), amount: '400', charge: '25', fromId: w, notPlanned: true, why: 'necessary', note: 'Soap' }, { wallets: [], items: [], categories: [], goals: [], debts: [] }, null, CTX);
  await setDoc(doc(db(), 'users', UID, 'settings', 'listViews'), { wallets: '{}' });
  const b = await ledgerBackup(UID, openLedger().ledger, '1.0.0');
  const was = JSON.stringify([book().entries.map((e) => [e.id, e.amount, e.fee, e.unplannedWhy, e.version].join()).sort(), book().wallets.map((x) => [x.name, x.balance])]);

  await newPerson();
  const first = await ledgerId();
  const p = (await prepareFile(b.bytes, {}, { uid: UID, name: 'Alice' })) as Prepared;
  assert.equal(p.what, 'ledger-backup');
  await fillLedger(UID, p, first, noStage);
  await open();
  assert.equal(JSON.stringify([book().entries.map((e) => [e.id, e.amount, e.fee, e.unplannedWhy, e.version].join()).sort(), book().wallets.map((x) => [x.name, x.balance])]), was);
  assert.equal(held(w), 8575);
  assert.equal((await getDoc(doc(db(), 'users', UID, 'settings', 'listViews'))).data()?.wallets, '{}');

  // One letter changed in the file, and it is refused.
  const broken = b.bytes.slice();
  broken[broken.length >> 1] ^= 1;
  const r = await prepareFile(broken, {}, { uid: UID, name: 'Alice' });
  assert.ok('problem' in r);
});

test('the older zip goes through the same conversion', async () => {
  await newPerson();
  const bytes = new Uint8Array(readFileSync(join(__dirname, '..', 'fixtures', 'dreda-transfer-v1', 'dreda-transfer-2026-12-21.zip')));
  const p = (await prepareFile(bytes, {}, { uid: UID, name: 'Alice' })) as Prepared;
  assert.equal(p.what, 'old-backup');
  assert.ok(p.report!.text.length > 500);
  assert.ok(p.questions.length > 0);
  void NOW;
});
