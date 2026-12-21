// New entry's preview, with the design's figures (Forms, New expense).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyEntry, type EntryDraft, type EntryItem, type EntryLookups } from '../src/entities/Money/model/entry';
import { lookAfter, previewOf } from '../src/entities/Money/model/entryPreview';

const now = new Date(2026, 11, 15, 9, 12);
const bill = (itemId: string, name: string, left: number, planned: number, day: number, accountId: string): EntryItem => ({ key: `${itemId}@2026-12`, itemId, bucketId: 'bills', bucketName: 'Monthly bills', name, type: 'Expense', categoryId: 'cat-bills', categoryName: 'Bills', left, accountId, planned, due: new Date(2026, 11, day) });

const look: EntryLookups = {
  wallets: [
    { id: 'everyday', name: 'Everyday', balance: 332000, savings: false, frozen: false },
    { id: 'mtn', name: 'MTN Mobile Money', balance: 45000, savings: false, frozen: false },
    { id: 'cash', name: 'Cash bag', balance: 35000, savings: false, frozen: false },
  ],
  items: [bill('elec', 'Electricity', 12000, 12000, 18, 'mtn'), bill('net', 'Internet', 15000, 15000, 20, 'mtn'), bill('water', 'Water', 5000, 5000, 22, 'cash'), bill('tv', 'TV subscription', 12000, 12000, 28, 'mtn'), bill('fees', 'School fees', 32000, 50000, 30, 'mtn'), bill('rent', 'Rent', 0, 80000, 1, 'everyday')],
  categories: [{ id: 'cat-eating', name: 'Eating out', type: 'Expense' }],
  goals: [],
  debts: [{ id: 'loan', name: 'Loan from Paul', lender: 'Paul', balance: 60000, side: 'owe' }],
};

const electricity: EntryDraft = { ...emptyEntry(now), amount: '12000', bucketId: 'bills', itemId: 'elec', fromId: 'mtn' };

test('an expense of 12 000 from MTN Mobile Money pays Electricity in full', () => {
  const p = previewOf(electricity, look, now);
  const byKey = new Map(p.changes.map((c) => [c.key, c]));
  assert.deepEqual([byKey.get('wallet:mtn')!.before, byKey.get('wallet:mtn')!.after], [45000, 33000]);
  const item = byKey.get('item:elec@2026-12')!;
  assert.equal(item.label, 'Electricity in December');
  assert.deepEqual([item.before, item.after, item.share, item.note], [0, 12000, 1, 'Paid in full']);
  const bills = byKey.get('bills')!;
  assert.deepEqual([bills.before, bills.after, bills.note], [76000, 64000, '4 payments left']);
  assert.equal(p.fine, 'Nothing is saved until you press Save expense.');
});

test('the row and the key facts', () => {
  const p = previewOf(electricity, look, now);
  assert.equal(p.row.title, 'Electricity');
  assert.equal(p.row.note, 'Monthly bills, Bills');
  assert.equal(p.row.amount, -12000);
  assert.equal(p.row.plan, 'Planned');
  assert.deepEqual(
    p.keys.map((k) => [k.label, k.value]),
    [
      ['Wallet', 'MTN Mobile Money'],
      ['Basket', 'Monthly bills'],
      ['Date and time', 'Today, 09:12'],
      ['Note', 'No note yet'],
    ],
  );
});

test('changing the wallet changes what moves', () => {
  const p = previewOf({ ...electricity, fromId: 'cash' }, look, now);
  const cash = p.changes.find((c) => c.key === 'wallet:cash')!;
  assert.deepEqual([cash.before, cash.after], [35000, 23000]);
  assert.ok(!p.changes.some((c) => c.key === 'wallet:mtn'));
});

test('part of an item leaves the rest to pay', () => {
  const p = previewOf({ ...electricity, amount: '5000' }, look, now);
  const item = p.changes.find((c) => c.field === 'item' && c.key.startsWith('item'))!;
  assert.deepEqual([item.after, item.note], [5000, '7\u202f000 left']);
});

test('a transfer moves both wallets, with the charge from the first', () => {
  const d: EntryDraft = { ...emptyEntry(now, 'transfer'), amount: '10000', charge: '100', fromId: 'everyday', toId: 'mtn' };
  const after = lookAfter(d, look);
  assert.equal(after.wallets.find((w) => w.id === 'everyday')!.balance, 321900);
  assert.equal(after.wallets.find((w) => w.id === 'mtn')!.balance, 55000);
  assert.equal(previewOf(d, look, now).row.amount, -10000);
});

test('a debt repayment lowers what is left', () => {
  const d: EntryDraft = { ...emptyEntry(now, 'debt'), amount: '20000', debtId: 'loan', fromId: 'everyday' };
  const c = previewOf(d, look, now).changes.find((x) => x.key === 'debt:loan')!;
  assert.deepEqual([c.before, c.after], [60000, 40000]);
});

test('no amount, no changes yet', () => {
  assert.deepEqual(previewOf({ ...electricity, amount: '' }, look, now).changes, []);
});

test('the chip: Planned for a basket item, none for a debt repayment', () => {
  assert.equal(previewOf(electricity, look, now).chip?.label, 'Planned');
  assert.equal(previewOf({ ...emptyEntry(now, 'debt'), amount: '1000', debtId: 'loan' }, look, now).chip, null);
});

test('an emergency adds to unplanned spending and says how much was an emergency (design: Medicine)', () => {
  const d: EntryDraft = { ...emptyEntry(now), amount: '15000', notPlanned: true, emergency: true, categoryId: 'cat-eating', fromId: 'mtn', note: 'Medicine' };
  const p = previewOf(d, { ...look, unplanned: { total: 26000, emergency: 0 } }, now);
  const u = p.changes.find((c) => c.key === 'unplanned')!;
  assert.deepEqual([u.label, u.before, u.after, u.note], ['Unplanned in December', 26000, 41000, '15\u202f000* of it was an emergency']);
  assert.equal(p.chip?.label, 'Not planned*');
  assert.equal(p.row.title, 'Medicine');
});

test('editing: Groceries 6 500 from Cash bag becomes 8 000 from MTN Mobile Money (design: Edit transaction)', async () => {
  const { editPreviewOf, hasEdits } = await import('../src/entities/Money/model/entryPreview');
  const food = (itemId: string, name: string, left: number, planned: number): EntryItem => ({ key: `${itemId}@2026-12`, itemId, bucketId: 'food', bucketName: 'Food', name, type: 'Expense', categoryId: 'cat-cooking', categoryName: 'Home cooking', left, accountId: 'cash', planned, due: null });
  const withFood: EntryLookups = { ...look, items: [...look.items, food('groceries', 'Groceries', 10000, 46000), food('market', 'Market', 18000, 30000)] };
  const original: EntryDraft = { ...emptyEntry(now), amount: '6500', bucketId: 'food', itemId: 'groceries', categoryId: 'cat-cooking', fromId: 'cash', note: 'Tomatoes, rice and oil' };
  const edited: EntryDraft = { ...original, amount: '8000', fromId: 'mtn' };
  assert.equal(hasEdits(original, original, withFood), false, 'nothing changed: Save changes waits');
  assert.equal(hasEdits(original, edited, withFood), true);
  const p = editPreviewOf(original, edited, withFood, now);
  assert.deepEqual(
    p.yours.map((c) => [c.label, c.before, c.after]),
    [
      ['Amount', '6\u202f500', '8\u202f000'],
      ['Wallet', 'Cash bag', 'MTN Mobile Money'],
    ],
  );
  const by = new Map(p.does.map((c) => [c.key, c]));
  assert.deepEqual([by.get('wallet:cash')!.before, by.get('wallet:cash')!.after, by.get('wallet:cash')!.note], [35000, 41500, 'Gets the 6\u202f500 back']);
  assert.deepEqual([by.get('wallet:mtn')!.before, by.get('wallet:mtn')!.after], [45000, 37000]);
  assert.deepEqual([by.get('basket:food')!.before, by.get('basket:food')!.after, by.get('basket:food')!.note], [48000, 49500, 'Of 76\u202f000 planned']);
  assert.deepEqual([by.get('move')!.before, by.get('move')!.after, by.get('move')!.note], [26000, 34000, 'MTN Mobile Money needs 71\u202f000 for bills']);
  assert.equal(p.fine, 'Nothing is saved until you press Save changes.');
});
