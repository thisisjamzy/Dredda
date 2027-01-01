// A ledger saved, read and shared through the real store and the real
// rules, on the Firestore emulator (npm run test:rules; a demo- project,
// never a real one). Everyone and every figure here is made up. Ama owns
// the ledger, Kofi can edit, Esi can only look, and Yaw is a stranger.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, initializeFirestore, memoryLocalCache, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { bookOf, makeBasket, makeCategory, makeChange, makeEntry, makeItem, makeWallet, wrongBalances, type Book, type Entry, type EntryType, type Wallet } from '../../src/core/ledger';
import { checksOf, createLedger, historyOf, ledgersOf, listenLedger, openStore, Refused, type LedgerNow } from '../../src/core/ledger/store';

const PROJECT = 'demo-dredda-ledger';
const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const L = 'home';
const TODAY = '2026-12-20';
const same: typeof assert.deepEqual = assert.deepEqual;
const is: typeof assert.equal = assert.equal;

const dbs = new Map<string, Firestore>();
function as(uid: string, device = 'phone'): Firestore {
  const key = `${uid}-${device}`;
  if (!dbs.has(key)) {
    const db = initializeFirestore(initializeApp({ projectId: PROJECT, apiKey: 'test' }, key), { localCache: memoryLocalCache() });
    const [host, port] = HOST.split(':');
    connectFirestoreEmulator(db, host, Number(port), { mockUserToken: { user_id: uid, sub: uid } });
    dbs.set(key, db);
  }
  return dbs.get(key)!;
}
const store = (uid: string, device?: string) => openStore({ db: as(uid, device), ledgerId: L, uid });
const stamp = (by = 'ama') => ({ by, now: Timestamp.now() });
const refused = (p: Promise<unknown>, words?: RegExp) => assert.rejects(p, (e: Error) => e instanceof Refused && (!words || words.test(e.message)) || assert.fail(`${e.name}: ${e.message}`));
const denied = (p: Promise<unknown>) => assert.rejects(p, (e: { code?: string }) => e.code === 'permission-denied' || assert.fail(String(e)));
const at = (uid: string, path: string) => doc(as(uid), `ledgers/${L}/${path}`);

async function book(uid = 'ama'): Promise<Book> {
  const list = async (kind: string) => (await getDocs(collection(as(uid), `ledgers/${L}/${kind}`))).docs.map((d) => d.data());
  const [wallets, entries, baskets, items, changes, months] = await Promise.all(['wallets', 'entries', 'baskets', 'items', 'changes', 'months'].map(list));
  return bookOf({ ledger: { homeCurrency: 'XAF' }, wallets, entries, baskets, items, changes, months } as never);
}
const entry = (id: string, type: EntryType, amount: number, g: Partial<Entry> = {}) => makeEntry({ id, type, amount, day: '2026-12-10', ...g }, stamp());
const save = async (uid: string, ...entries: Entry[]) => store(uid).recordEntries(entries, await book(uid), TODAY);
const held = async (id: string) => ((await getDoc(at('ama', `wallets/${id}`))).data() as Wallet).balance;
const got = async (id: string) => (await getDoc(at('ama', `entries/${id}`))).data() as Entry;
/** After every test: each balance is what its entries add up to. */
const sums = async () => same(wrongBalances(await book()), []);

const wallet = (id: string, currency = 'XAF') => makeWallet({ id, name: id, type: 'cash', currency }, stamp());
const addWallet = (id: string, start = 0, currency = 'XAF') => store('ama').saveWallet(wallet(id, currency), start ? entry(`open:${id}`, 'adjustment', start, { toWalletId: id, reason: 'opening', day: '2026-01-01' }) : null);

beforeEach(async () => {
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  for (const uid of ['ama', 'kofi', 'esi', 'yaw']) await setDoc(doc(as(uid), 'users', uid), { name: uid, archived: false });
  await createLedger(as('ama'), 'ama', { id: L, name: 'Home', homeCurrency: 'XAF', timeZone: 'Africa/Douala', ownerName: 'Ama' });
  await updateDoc(doc(as('ama'), 'ledgers', L), { memberIds: ['ama', 'kofi', 'esi'], members: { ama: { role: 'owner', name: 'Ama' }, kofi: { role: 'editor', name: 'Kofi' }, esi: { role: 'viewer', name: 'Esi' } } });
  await addWallet('cash', 100000);
  await addWallet('momo');
  await store('ama').saveBasket(makeBasket({ id: 'bills', type: 'spending', name: 'Bills', currency: 'XAF' }, stamp()), await book());
  await store('ama').saveItem(makeItem({ id: 'power', basketId: 'bills', name: 'Power', direction: 'out', amounts: [{ from: '0001-01-01', amount: 20000 }], repeat: [{ from: '2026-10-05', every: 'month', days: [5], until: null }] }, stamp()));
});

test('a ledger is made, opened, used and read back', async () => {
  is((await getDoc(doc(as('ama'), 'users/ama'))).data()!.ledgerId, L);
  // Made twice, such as by a double tap, it is one.
  await createLedger(as('ama'), 'ama', { id: 'second', name: 'Home', homeCurrency: 'XAF', timeZone: 'Africa/Douala', ownerName: 'Ama' });
  same((await ledgersOf(as('ama'), 'ama')).map((l) => l.id), [L]);
  same((await ledgersOf(as('kofi'), 'kofi')).map((l) => l.id), [L]);
  same(await ledgersOf(as('yaw'), 'yaw'), []);

  is(await save('ama', entry('e1', 'out', 20000, { fromWalletId: 'cash', forItemId: 'power', fee: 150 })), true);
  is(await held('cash'), 79850);
  const e = await got('e1');
  // The month it pays was found for it, and the time is the server's.
  same([e.forPeriods, e.version, e.createdBy, e.walletIds], [['2026-12'], 1, 'ama', ['cash']]);
  assert.ok(e.updatedAt instanceof Timestamp);
  await sums();
});

test('two people save on one wallet at once, and both count', async () => {
  await Promise.all([save('ama', entry('a', 'out', 1000, { fromWalletId: 'cash' })), save('kofi', entry('k', 'out', 2000, { fromWalletId: 'cash' })), store('ama', 'laptop').recordEntries([entry('b', 'out', 4000, { fromWalletId: 'cash' })], await book(), TODAY)]);
  is(await held('cash'), 93000);
  await sums();
});

test('two people edit one entry, and the second is told', async () => {
  await save('ama', entry('e1', 'out', 1000, { fromWalletId: 'cash' }));
  const both = await Promise.allSettled([store('ama').editEntry('e1', 1, { amount: 1500 }, TODAY), store('kofi').editEntry('e1', 1, { amount: 1700 }, TODAY)]);
  same(both.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  const no = both.find((r): r is PromiseRejectedResult => r.status === 'rejected')!;
  is(no.reason.message, 'Someone else changed this. Look again.');
  is((await got('e1')).version, 2);
  is(await held('cash'), 100000 - (await got('e1')).amount);
  await sums();
});

test('the same save sent twice counts once', async () => {
  const e = entry('e1', 'out', 1000, { fromWalletId: 'cash' });
  same((await Promise.all([save('ama', e), store('ama', 'laptop').recordEntries([e], await book(), TODAY)])).sort(), [false, true]);
  is(await save('ama', e), false);
  is(await held('cash'), 99000);
  // A group that is only partly there is a mistake, not a repeat.
  await refused(save('ama', e, entry('e2', 'out', 5, { fromWalletId: 'cash' })), /already saved/);
});

test('a stranger reads nothing and writes nothing', async () => {
  for (const kind of ['wallets', 'entries', 'baskets', 'items', 'changes', 'categories', 'checks', 'months', 'rates', 'history']) await denied(getDocs(collection(as('yaw'), `ledgers/${L}/${kind}`)));
  await denied(getDoc(doc(as('yaw'), 'ledgers', L)));
  await denied(getDocs(collection(as('yaw'), 'ledgers')));
  await denied(store('yaw').recordEntries([entry('e1', 'out', 1000, { fromWalletId: 'cash' })], await book(), TODAY));
  // Nor can they let themselves in, or open it as theirs.
  await denied(updateDoc(doc(as('yaw'), 'ledgers', L), { memberIds: ['ama', 'kofi', 'esi', 'yaw'] }));
  await denied(updateDoc(doc(as('yaw'), 'users/yaw'), { ledgerId: L }));
  await denied(setDoc(doc(as('yaw'), 'ledgers/theirs'), { id: 'theirs', name: 'x', homeCurrency: 'XAF', timeZone: 'UTC', status: 'active', memberIds: ['yaw', 'ama'], members: { yaw: { role: 'owner', name: 'Yaw' }, ama: { role: 'editor', name: 'Ama' } }, createdBy: 'yaw', createdAt: Timestamp.now() }));
});

test('a viewer reads everything and writes nothing', async () => {
  is((await book('esi')).wallets.length, 2);
  await denied(save('esi', entry('e1', 'out', 1000, { fromWalletId: 'cash' })));
  await denied(store('esi').saveBasket(makeBasket({ id: 'mine', type: 'spending', name: 'Mine', currency: 'XAF' }, stamp('esi')), await book()));
  await denied(store('esi').saveWallet(wallet('mine')));
  await denied(store('esi').setChange(makeChange({ kind: 'skipped', itemId: 'power', from: '2026-12' }, stamp('esi'))));
  await denied(store('esi').saveRates('2026-12-20', { USD: 600 }, 'market'));
});

test('someone taken out, or whose account is archived, is out at once', async () => {
  await updateDoc(doc(as('ama'), 'ledgers', L), { memberIds: ['ama'], members: { ama: { role: 'owner', name: 'Ama' } } });
  await denied(getDocs(collection(as('kofi'), `ledgers/${L}/entries`)));
  await fetch(`http://${HOST}/v1/projects/${PROJECT}/databases/(default)/documents/users/ama?updateMask.fieldPaths=archived`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { archived: { booleanValue: true } } }) });
  await denied(getDocs(collection(as('ama'), `ledgers/${L}/entries`)));
});

test('only an owner changes the ledger, it always has one, and it never goes back to moving', async () => {
  const l = doc(as('ama'), 'ledgers', L);
  await updateDoc(l, { cushion: 50000 });
  await denied(updateDoc(doc(as('kofi'), 'ledgers', L), { cushion: 1 }));
  await denied(updateDoc(doc(as('kofi'), 'ledgers', L), { 'members.kofi.role': 'owner' }));
  await denied(updateDoc(l, { 'members.ama.role': 'editor' }));
  await denied(updateDoc(l, { memberIds: ['kofi', 'esi'], members: { kofi: { role: 'owner', name: 'Kofi' }, esi: { role: 'viewer', name: 'Esi' } } }));
  await denied(updateDoc(l, { memberIds: ['ama', 'kofi', 'esi', 'yaw'] }));
  await denied(updateDoc(l, { status: 'moving' }));
  await denied(updateDoc(l, { createdBy: 'kofi' }));
  await denied(deleteDoc(l));
});

test('a balance changed with no entry is refused', async () => {
  await denied(updateDoc(at('ama', 'wallets/cash'), { balance: 5000000 }));
  // Nor with an entry from before, another wallet's, or none that exists.
  await denied(updateDoc(at('ama', 'wallets/cash'), { balance: 5000000, lastEntryId: 'open:cash' }));
  await denied(updateDoc(at('ama', 'wallets/momo'), { balance: 5000000, lastEntryId: 'open:cash' }));
  await denied(updateDoc(at('ama', 'wallets/cash'), { balance: 5000000, lastEntryId: 'nothing' }));
  await denied(setDoc(at('ama', 'wallets/new'), { ...wallet('new'), balance: 700 }));
  await denied(deleteDoc(at('ama', 'wallets/cash')));
  const b = writeBatch(as('ama'));
  b.set(at('ama', 'entries/sly'), { ...entry('sly', 'out', 5, { fromWalletId: 'cash' }), updatedAt: serverTimestamp() });
  b.update(at('ama', 'wallets/momo'), { balance: 900, lastEntryId: 'sly' });
  await denied(b.commit());
  // Its own details can change, and its balance does not.
  await store('kofi').saveWallet({ ...wallet('cash'), name: 'Pocket', balance: 7, lastEntryId: null });
  const w = (await getDoc(at('ama', 'wallets/cash'))).data() as Wallet;
  same([w.name, w.balance, w.lastEntryId], ['Pocket', 100000, 'open:cash']);
  await refused(store('ama').saveWallet({ ...w, currency: 'USD' }), /keeps its currency/);
  await denied(updateDoc(at('ama', 'wallets/cash'), { currency: 'USD' }));
});

test('a group is saved whole or not at all, and goes and comes back together', async () => {
  const group = (to: string) => [entry('g1', 'transfer', 30000, { fromWalletId: 'cash', toWalletId: to, groupId: 'g' }), entry('g2', 'out', 5000, { fromWalletId: 'momo', forItemId: 'power', groupId: 'g' })];
  await refused(save('ama', ...group('nowhere')), /wallet no longer exists/);
  is((await getDoc(at('ama', 'entries/g2'))).exists(), false);
  same([await held('cash'), await held('momo')], [100000, 0]);
  await save('ama', ...group('momo'));
  same([await held('cash'), await held('momo')], [70000, 25000]);
  await store('kofi').deleteEntries(['g2'], TODAY);
  same([await held('cash'), await held('momo'), (await got('g1')).status], [100000, 0, 'deleted']);
  // Twice is once.
  await store('kofi').deleteEntries(['g1', 'g2'], TODAY);
  is(await held('cash'), 100000);
  await store('ama').restoreEntries(['g1'], TODAY);
  same([await held('cash'), await held('momo'), (await got('g2')).status], [70000, 25000, 'active']);
  await sums();
});

test('an edit from one wallet to another puts both right, and keeps what it was', async () => {
  await save('ama', entry('e1', 'out', 10000, { fromWalletId: 'cash', description: 'Shoes' }));
  await store('kofi').editEntry('e1', 1, { fromWalletId: 'momo', amount: 12000, fee: 200 }, TODAY);
  same([await held('cash'), await held('momo')], [100000, -12200]);
  const e = await got('e1');
  same([e.version, e.createdBy, e.updatedBy, e.walletIds], [2, 'ama', 'kofi', ['momo']]);
  const past = await historyOf(as('esi'), L, 'entries/e1');
  same(past.map((h) => [h.kind, h.by, h.before]), [['edited', 'kofi', { fromWalletId: 'cash', amount: 10000, fee: 0, walletIds: ['cash'], version: 1, updatedBy: 'ama' }]]);
  // An edit that changes nothing is not an edit.
  await store('kofi').editEntry('e1', 2, { amount: 12000 }, TODAY);
  is((await got('e1')).version, 2);
  await sums();
});

test('the rules keep entries honest when the store is gone round', async () => {
  await save('ama', entry('e1', 'out', 1000, { fromWalletId: 'cash' }));
  const e = await got('e1');
  const now = { updatedAt: serverTimestamp(), updatedBy: 'ama' };
  const set = (g: object) => setDoc(at('ama', 'entries/new'), { ...entry('new', 'out', 10, { fromWalletId: 'cash' }), ...now, ...g });
  await denied(deleteDoc(at('ama', 'entries/e1')));
  await denied(updateDoc(at('ama', 'entries/e1'), { ...now, description: 'x' })); // same version
  await denied(updateDoc(at('ama', 'entries/e1'), { ...now, version: 3 }));
  await denied(updateDoc(at('ama', 'entries/e1'), { ...now, version: 2, createdBy: 'kofi' }));
  await denied(updateDoc(at('ama', 'entries/e1'), { ...now, version: 2, updatedBy: 'kofi' }));
  await denied(updateDoc(at('ama', 'entries/e1'), { ...now, version: 2, updatedAt: e.updatedAt })); // an old clock
  await updateDoc(at('ama', 'entries/e1'), { ...now, version: 2 });
  for (const bad of [{ amount: 0 }, { amount: -5 }, { amount: 'ten' }, { fee: -1 }, { type: 'in' }, { toWalletId: 'cash' }, { type: 'gift' }, { walletIds: [] }, { walletIds: ['cash', 'momo'] }, { day: '10/12/2026' }, { month: '2026' }, { createdBy: 'kofi' }, { version: 2 }, { refund: true }, { interest: 50 }, { fromWalletId: null, walletIds: [], type: 'off_book' }]) await denied(set(bad).catch((x) => Promise.reject(x)));
  await set({});
  // History and checks are written once.
  const h = (await getDocs(collection(as('ama'), `ledgers/${L}/history`))).docs[0] ?? null;
  await setDoc(at('ama', 'history/h'), { id: 'h', recordId: 'entries/e1', kind: 'edited', before: null, report: null, at: Timestamp.now(), by: 'ama' });
  await denied(updateDoc(at('ama', 'history/h'), { before: { amount: 1 } }));
  await denied(deleteDoc(at('ama', 'history/h')));
  await denied(setDoc(at('ama', 'history/h2'), { id: 'h2', recordId: 'entries/e1', kind: 'edited', before: null, report: null, at: Timestamp.now(), by: 'kofi' }));
  is(h, null);
});

test('a balance check: each wallet then shows what was counted, and explaining it moves no balance', async () => {
  const check = (id: string, cash: number, momo: number, now: [number, number]) => ({ id, at: Timestamp.now(), from: null, to: '2026-12-15', wallets: { cash: { held: cash, dredda: now[0] }, momo: { held: momo, dredda: now[1] } }, notes: null });
  await store('ama').recordCheck(check('c1', 93000, 400, [100000, 0]));
  await store('ama').recordCheck(check('c1', 93000, 400, [100000, 0])); // sent twice
  same([await held('cash'), await held('momo')], [93000, 400]);
  same([(await got('gap:c1:cash')).fromWalletId, (await got('gap:c1:momo')).toWalletId], ['cash', 'momo']);
  // Someone else recorded in between: count again.
  await refused(store('kofi').recordCheck(check('c2', 1, 1, [100000, 0])), /while you were counting/);

  await save('ama', entry('meal', 'out', 5000, { fromWalletId: 'cash', explainsIds: ['gap:c1:cash'] }));
  same([await held('cash'), (await got('gap:c1:cash')).amount], [93000, 2000]);
  // A forgotten transfer explains missing money in one and extra in the other.
  await save('ama', entry('move', 'transfer', 400, { fromWalletId: 'cash', toWalletId: 'momo', explainsIds: ['gap:c1:cash', 'gap:c1:momo'] }));
  same([await held('cash'), await held('momo'), (await got('gap:c1:cash')).amount, (await got('gap:c1:momo')).status], [93000, 400, 1600, 'deleted']);
  // More than was missing: the rest is extra now.
  await store('ama').editEntry('meal', 1, { amount: 7000 }, TODAY);
  const over = await got('gap:c1:cash');
  same([await held('cash'), over.toWalletId, over.amount], [93000, 'cash', 400]);
  // Taken back, everything is missing again.
  await store('ama').deleteEntries(['meal'], TODAY);
  await store('ama').deleteEntries(['move'], TODAY);
  same([await held('cash'), (await got('gap:c1:cash')).amount, (await got('gap:c1:cash')).fromWalletId, (await got('gap:c1:momo')).amount, (await got('gap:c1:momo')).status], [93000, 7000, 'cash', 400, 'active']);

  await refused(store('ama').editEntry('gap:c1:cash', (await got('gap:c1:cash')).version, { amount: 1 }, TODAY), /Explain it or accept it/);
  await refused(store('ama').deleteEntries(['gap:c1:cash'], TODAY), /Explain it or accept it/);
  await refused(save('ama', entry('x', 'out', 1, { fromWalletId: 'cash', explainsIds: ['open:cash'] })), /Only money a balance check found/);
  await store('ama').acceptGap('gap:c1:cash', (await got('gap:c1:cash')).version, TODAY);
  same([(await got('gap:c1:cash')).reason, await held('cash')], ['accepted', 93000]);
  await denied(updateDoc(at('ama', 'checks/c1'), { notes: 'x' }));
  is((await checksOf(as('esi'), L)).length, 1);
  await sums();
});

test('a check of thirty wallets, in more than one save', async () => {
  const ids = Array.from({ length: 30 }, (_, n) => `w${n}`);
  for (const id of ids) await addWallet(id);
  const wallets = Object.fromEntries(ids.map((id, n) => [id, { held: n + 1, dredda: 0 }]));
  await store('kofi').recordCheck({ id: 'big', at: Timestamp.now(), from: null, to: TODAY, wallets, notes: null });
  same(await Promise.all(ids.map(held)), ids.map((_, n) => n + 1));
  // One entry for each of as many wallets as a save can take.
  const many = (n: number, name: string) => ids.slice(0, n).map((id, i) => entry(`${name}${i}`, 'in', 10, { toWalletId: id, groupId: name }));
  await save('kofi', ...many(17, 'a'));
  await refused(save('kofi', ...many(18, 'b')), /smaller parts/);
  // And many entries on one wallet are one save.
  await save('kofi', ...Array.from({ length: 60 }, (_, n) => entry(`c${n}`, 'out', 1, { fromWalletId: 'cash', groupId: 'c' })));
  is(await held('cash'), 99940);
  await sums();
});

test('a closed month keeps its figures', async () => {
  await save('ama', entry('nov', 'out', 20000, { fromWalletId: 'cash', day: '2026-11-05', forItemId: 'power' }), entry('dec', 'out', 1000, { fromWalletId: 'cash' }));
  await store('ama').recordCheck({ id: 'c', at: Timestamp.now(), from: null, to: '2026-11-30', wallets: { cash: { held: 70000, dredda: 79000 } }, notes: null });
  await refused(store('ama').closeMonth('2026-12', await book(), TODAY), /not over/);
  // A phone that has not seen the last entry cannot close it.
  const old = await book();
  await save('kofi', entry('late', 'out', 500, { fromWalletId: 'cash' }));
  await refused(store('ama').closeMonth('2026-11', old, TODAY), /cash does not match/);
  await store('ama').saveMonth('2026-11', { snoozed: ['power'] });
  await store('ama').closeMonth('2026-11', await book(), TODAY);
  const m = (await getDoc(at('esi', 'months/2026-11'))).data()!;
  same([m.status, m.wallets, m.baskets, m.snoozed], ['closed', { cash: 71000, momo: 0 }, { bills: { planned: 20000, actual: 20000, total: null } }, ['power']]);

  await refused(store('ama').closeMonth('2026-11', await book(), TODAY), /already closed/);
  await refused(save('ama', entry('x', 'out', 1, { fromWalletId: 'cash', day: '2026-11-20' })), /month is closed/);
  await refused(store('ama').editEntry('nov', 1, { amount: 5 }, TODAY), /month is closed/);
  await refused(store('ama').editEntry('dec', 1, { day: '2026-11-20' }, TODAY), /month is closed/);
  await refused(store('ama').deleteEntries(['nov'], TODAY), /month is closed/);
  await denied(updateDoc(at('ama', 'months/2026-11'), { status: 'open' }));
  await denied(setDoc(at('ama', 'entries/y'), { ...entry('y', 'out', 1, { fromWalletId: 'cash', day: '2026-11-20' }), updatedAt: serverTimestamp() }));
  await denied(updateDoc(at('ama', 'entries/nov'), { version: 2, updatedBy: 'ama', updatedAt: serverTimestamp() }));
  await store('ama').saveMonth('2026-11', { snoozed: [] });

  // What was missing in November can still be explained: November stays, and December puts it right.
  await save('ama', entry('found', 'out', 4000, { fromWalletId: 'cash', explainsIds: ['gap:c:cash'] }));
  same([await held('cash'), (await got('gap:c:cash')).amount], [69500, 9000]);
  const back = await got('gap:c:cash:found:1');
  same([back.toWalletId, back.amount, back.day, back.reason], ['cash', 4000, TODAY, 'unexplained']);
  await sums();
});

test('baskets, lines, changes and categories: what fits, and what was there before', async () => {
  const s = store('kofi');
  const basket = (id: string, type: Parameters<typeof makeBasket>[0]['type'], g = {}) => makeBasket({ id, type, name: id, currency: 'XAF', ...g }, stamp('kofi'));
  await s.saveBasket(basket('house', 'spending'), await book());
  await s.saveBasket({ ...basket('bills', 'spending'), name: 'Bills', insideId: 'house' }, await book());
  await refused(s.saveBasket(basket('deep', 'spending', { insideId: 'bills' }), await book()), /already inside another/);
  await refused(s.saveBasket({ ...basket('bills', 'income') }, await book()), /does not fit/);
  await refused(s.saveItem(makeItem({ id: 'i', basketId: 'bills', name: 'Pay', direction: 'in' }, stamp())), /cannot hold/);
  await refused(s.saveItem(makeItem({ id: 'i', basketId: 'none', name: 'Pay', direction: 'in' }, stamp())), /no longer exists/);
  const share = (id: string, percent: number) => basket(id, 'savings', { savings: { how: 'whenever', floor: null, share: { walletId: 'momo', percent } } });
  await s.saveBasket(share('roof', 60), await book());
  await refused(s.saveBasket(share('car', 50), await book()), /more than 100/);
  // The outer one goes, and the inner one stands alone.
  await s.saveBasket({ ...basket('house', 'spending'), visibility: 'deleted' }, await book());
  is((await book()).basket.get('bills')!.insideId, null);
  same((await historyOf(as('ama'), L, 'baskets/bills')).map((h) => h.before), [{ insideId: 'house' }, { insideId: null }]);

  const skip = makeChange({ kind: 'skipped', itemId: 'power', from: '2026-12' }, stamp('kofi'));
  await Promise.all([s.setChange(skip), store('ama').setChange({ ...skip, note: 'Away' })]);
  is((await book()).changes.length, 1);
  await s.undoChange(skip.id);
  is((await book()).changes[0].status, 'undone');
  await s.saveCategory(makeCategory({ id: 'food', name: 'Food', type: 'Expense' }, stamp()));
  await s.saveRates('2026-12-20', { USD: 600 }, 'market');
  await s.saveRates('2026-12-20', { EUR: 655.957 }, 'market');
  same((await getDoc(at('esi', 'rates/2026-12-20'))).data()!.rates, { USD: 600, EUR: 655.957 });
});

test('the phone hears every change, from everyone, once each', async () => {
  const seen: LedgerNow[] = [];
  const stop = listenLedger(as('esi', 'tablet'), L, (d) => seen.push(d), (e) => assert.fail(e));
  const until = async (ok: (d: LedgerNow) => boolean) => {
    for (let n = 0; n < 100; n++) {
      if (seen.length && ok(seen.at(-1)!)) return seen.at(-1)!;
      await new Promise((r) => setTimeout(r, 50));
    }
    return assert.fail('The phone never heard it.');
  };
  const first = await until(() => true);
  same([first.wallets.length, first.entries.length, first.items.length, first.ledger.name], [2, 1, 1, 'Home']);
  await save('ama', entry('e1', 'out', 1000, { fromWalletId: 'cash' }));
  await until((d) => d.entries.length === 2 && d.wallets.find((w) => w.id === 'cash')!.balance === 99000);
  await store('kofi').deleteEntries(['e1'], TODAY);
  const last = await until((d) => d.entries.find((e) => e.id === 'e1')?.status === 'deleted' && d.wallets.find((w) => w.id === 'cash')!.balance === 100000);
  same(wrongBalances(bookOf(last)), []);
  stop();
  const errors: Error[] = [];
  const no = listenLedger(as('yaw'), L, () => assert.fail('A stranger saw it.'), (e) => errors.push(e));
  await new Promise((r) => setTimeout(r, 500));
  assert.ok(errors.length);
  no();
});

test('a move may write balances and clear itself, until it is done', async () => {
  const m = (path: string) => doc(as('yaw'), `ledgers/new${path}`);
  await setDoc(m(''), { id: 'new', name: 'New', kind: 'personal', homeCurrency: 'XAF', timeZone: 'UTC', cushion: null, members: { yaw: { role: 'owner', name: 'Yaw' } }, memberIds: ['yaw'], status: 'moving', batchId: 'b1', createdBy: 'yaw', createdAt: Timestamp.now() });
  await setDoc(m('/wallets/w'), { ...wallet('w'), balance: 900 });
  const old = { ...entry('o', 'adjustment', 900, { toWalletId: 'w', reason: 'opening', batchId: 'b1' }), createdBy: 'yaw', updatedBy: 'yaw', version: 4 };
  await setDoc(m('/entries/o'), old);
  await setDoc(m('/entries/p'), { ...old, id: 'p', batchId: 'b0' });
  await deleteDoc(m('/entries/o'));
  // One an import made years ago keeps that import's batch. It is cleared like the rest.
  await deleteDoc(m('/entries/p'));
  await setDoc(m('/entries/p'), { ...old, id: 'p', batchId: 'b0' });
  await deleteDoc(m('/wallets/w'));
  await setDoc(m('/wallets/w'), { ...wallet('w'), balance: 900 });
  await runTransaction(as('yaw'), async (t) => {
    t.update(m(''), { status: 'active', batchId: null });
    t.update(doc(as('yaw'), 'users/yaw'), { ledgerId: 'new' });
  });
  await denied(updateDoc(m('/wallets/w'), { balance: 1 }));
  await denied(deleteDoc(m('/wallets/w')));
  await denied(deleteDoc(m('/entries/p')));
});
