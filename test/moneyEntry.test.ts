import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  amountOfEntry,
  balanceAfter,
  basketsFor,
  emptyEntry,
  entryFromLink,
  entryProblem,
  itemsIn,
  minutesOf,
  pressKey,
  summaryOf,
  typedAmount,
  whenLabel,
  withPlanned,
  draftOfStored as storedDraft,
  withBasket,
  withItem,
  withType,
  entryWalletName,
  gapId,
  type EntryItem,
  type EntryLookups,
} from '../src/entities/Money/model/entry';
import { fcfa } from '../src/entities/Money/model/format';

const NOW = new Date(2026, 11, 15, 9, 12);

const item = (itemId: string, bucketId: string, bucketName: string, name: string, type: EntryItem['type'], left: number, accountId: string | null = null): EntryItem => ({
  key: `${itemId}@2026-12`,
  itemId,
  bucketId,
  bucketName,
  name,
  type,
  categoryId: `${itemId}-cat`,
  categoryName: name,
  left,
  accountId,
});

const LOOK: EntryLookups = {
  wallets: [
    { id: 'everyday', name: 'Everyday', balance: 332000, savings: false, frozen: false },
    { id: 'mtn', name: 'MTN Mobile Money', balance: 45000, savings: false, frozen: false },
    { id: 'rainy', name: 'Rainy day', balance: 188000, savings: true, frozen: false },
  ],
  items: [
    item('elec', 'bills', 'Monthly bills', 'Electricity', 'Expense', 12000, 'mtn'),
    item('net', 'bills', 'Monthly bills', 'Internet', 'Expense', 15000, 'mtn'),
    item('groceries', 'food', 'Food', 'Groceries', 'Expense', 30000),
    item('monday', 'shop', 'Shop sales', "Monday's takings", 'Income', 45000, 'mtn'),
  ],
  categories: [{ id: 'eating', name: 'Eating out', type: 'Expense' }],
  goals: [{ id: 'roof', name: 'Roof repair' }],
  debts: [{ id: 'machine', name: 'Sewing machine', lender: 'Aunty Grace', balance: 40000, side: 'owe' }, { id: 'emmanuel', name: 'Loan to Emmanuel', lender: 'Emmanuel', balance: 15000, side: 'owed' }],
};

test('the number pad: no leading zeros, 000, back, at most 12 digits', () => {
  assert.equal(pressKey('', '0'), '');
  assert.equal(pressKey('', '000'), '');
  assert.equal(pressKey('12', '000'), '12000');
  assert.equal(pressKey('12000', 'back'), '1200');
  assert.equal(pressKey('999999999999', '1'), '999999999999');
});

test('typing the amount keeps digits and two decimal places', () => {
  assert.equal(typedAmount('12 000'), '12000');
  assert.equal(typedAmount('007'), '7');
  assert.equal(typedAmount('12.345'), '12.34');
  assert.equal(typedAmount('.5'), '0.5');
  assert.equal(amountOfEntry('12000'), 12000);
  assert.equal(amountOfEntry(''), 0);
});

test('baskets and items for each type', () => {
  assert.deepEqual(
    basketsFor('expense', LOOK.items).map((b) => [b.name, b.left, b.count]),
    [
      ['Monthly bills', 27000, 2],
      ['Food', 30000, 1],
    ],
  );
  assert.deepEqual(basketsFor('income', LOOK.items).map((b) => b.name), ['Shop sales']);
  assert.deepEqual(basketsFor('transfer', LOOK.items), []);
  assert.deepEqual(itemsIn('expense', 'bills', LOOK.items).map((i) => i.name), ['Electricity', 'Internet']);
});

test('choosing an item sets its category, wallet and what is left to pay', () => {
  const d = withItem(emptyEntry(NOW), LOOK.items[0]);
  assert.equal(d.categoryId, 'elec-cat');
  assert.equal(d.fromId, 'mtn');
  assert.equal(d.amount, '12000');
  assert.equal(summaryOf(d, LOOK), 'Electricity, in Monthly bills');
  // A typed amount and a chosen wallet stay.
  const typed = withItem({ ...emptyEntry(NOW), amount: '5000', fromId: 'everyday' }, LOOK.items[0]);
  assert.equal(typed.amount, '5000');
  assert.equal(typed.fromId, 'everyday');
  // Income goes into the item's wallet.
  assert.equal(withItem(emptyEntry(NOW, 'income'), LOOK.items[3]).toId, 'mtn');
});

test('not planned asks for a category', () => {
  const d = withBasket({ ...emptyEntry(NOW), amount: '2500', fromId: 'mtn' }, null);
  assert.equal(d.notPlanned, true);
  assert.equal(entryProblem(d, LOOK), 'Choose a category.');
  const done = { ...d, categoryId: 'eating' };
  assert.equal(entryProblem(done, LOOK), null);
  assert.equal(summaryOf(done, LOOK), 'Not planned, Eating out');
});

test('changing the type keeps the amount and the wallet', () => {
  const d = { ...emptyEntry(NOW), amount: '50000', fromId: 'everyday', note: 'For the week' };
  const t = withType(d, 'transfer');
  assert.equal(t.type, 'transfer');
  assert.equal(t.amount, '50000');
  assert.equal(t.fromId, 'everyday');
  assert.equal(t.note, 'For the week');
  const i = withType(d, 'income');
  assert.equal(i.toId, 'everyday');
  assert.equal(i.fromId, null);
});

test('what stops it being saved', () => {
  const base = { ...emptyEntry(NOW, 'transfer'), amount: '50000', fromId: 'everyday' };
  assert.equal(entryProblem({ ...base, amount: '' }, LOOK), 'Type the amount.');
  assert.equal(entryProblem(base, LOOK), 'Choose the wallet it goes to.');
  assert.equal(entryProblem({ ...base, toId: 'everyday' }, LOOK), 'Choose two different wallets.');
  assert.equal(entryProblem({ ...base, toId: 'mtn' }, LOOK), null);
  assert.equal(entryProblem({ ...base, fromId: 'mtn', toId: 'everyday', charge: '500', amount: '45000' }, LOOK), 'MTN Mobile Money has only 45\u202f000 FCFA.');
  assert.equal(entryProblem({ ...emptyEntry(NOW, 'debt'), amount: '5000', fromId: 'everyday' }, LOOK), 'Choose the debt.');
  assert.equal(entryProblem({ ...emptyEntry(NOW, 'expense'), amount: '5000', fromId: 'everyday' }, LOOK), 'Choose the basket it is paid from, or Not planned.');
});

test('banner summaries for savings, transfer and debt', () => {
  assert.equal(summaryOf({ ...emptyEntry(NOW, 'savings'), goalId: 'roof' }, LOOK), 'Roof repair, a savings basket');
  assert.equal(summaryOf({ ...emptyEntry(NOW, 'savings'), toId: 'rainy' }, LOOK), 'Into Rainy day');
  assert.equal(summaryOf({ ...emptyEntry(NOW, 'transfer'), fromId: 'everyday', toId: 'mtn' }, LOOK), 'Everyday to MTN Mobile Money');
  assert.equal(summaryOf({ ...emptyEntry(NOW, 'debt'), debtId: 'machine' }, LOOK), 'Sewing machine, to Aunty Grace');
});

test('when it happened', () => {
  assert.equal(whenLabel('2026-12-15', null, NOW), 'Today, 09:12');
  assert.equal(whenLabel('2026-12-14', 18 * 60 + 40, NOW), 'Yesterday, 18:40');
  assert.equal(whenLabel('2026-12-09', 19 * 60 + 5, NOW), 'Wed 9 Dec, 19:05');
  assert.equal(minutesOf('09:12'), 552);
  assert.equal(minutesOf('24:00'), null);
  assert.equal(minutesOf('0912'), 552);
  assert.equal(minutesOf('912'), 552);
  assert.equal(minutesOf('9:1'), null);
});

test('what is left in the wallet after saving', () => {
  assert.deepEqual(balanceAfter({ ...emptyEntry(NOW), amount: '12000', fromId: 'mtn' }, LOOK), { walletId: 'mtn', balance: 33000 });
  assert.deepEqual(balanceAfter({ ...emptyEntry(NOW, 'transfer'), amount: '10000', charge: '500', fromId: 'mtn' }, LOOK), { walletId: 'mtn', balance: 34500 });
  assert.deepEqual(balanceAfter({ ...emptyEntry(NOW, 'income'), amount: '45000', toId: 'mtn' }, LOOK), { walletId: 'mtn', balance: 90000 });
});

test('a link fills the form', () => {
  const p = new URLSearchParams('type=transfer&from=everyday&to=mtn&amount=26000');
  const d = entryFromLink(p, NOW);
  assert.equal(d.type, 'transfer');
  assert.equal(d.fromId, 'everyday');
  assert.equal(d.toId, 'mtn');
  assert.equal(d.amount, '26000');
  assert.equal(entryFromLink(new URLSearchParams('wallet=mtn'), NOW).fromId, 'mtn');
  assert.equal(entryFromLink(new URLSearchParams('type=income&wallet=mtn'), NOW).toId, 'mtn');
  assert.equal(entryFromLink(new URLSearchParams('type=nonsense'), NOW).type, 'expense');
});

test('was it planned: Not planned may be an emergency; Planned takes it away (build brief B2)', () => {
  const d = withPlanned(emptyEntry(new Date(2026, 11, 15)), false);
  assert.equal(d.notPlanned, true);
  const urgent = { ...d, emergency: true, categoryId: 'cat-health' };
  assert.equal(withPlanned(urgent, true).emergency, false);
  assert.equal(withPlanned(urgent, true).notPlanned, false);
  assert.equal(withPlanned(urgent, false), urgent, 'choosing the same answer changes nothing');
  assert.equal(storedDraft({ id: 'x', record: 'transaction', date: new Date(2026, 11, 12), amount: 15000, direction: 'Outflow', type: 'Expense', accountId: 'mtn', categoryId: 'cat-health', bucketItem: null, emergency: true } as never, null).emergency, true);
});

test('salary that comes early counts for the next month', async () => {
  const { countsFor, countsForChoices, defaultForMonth, emptyEntry: empty } = await import('../src/entities/Money/model/entry');
  assert.deepEqual(countsForChoices('2026-12-24'), ['2026-12', '2027-01']);
  assert.deepEqual(countsForChoices('2027-01-03'), ['2026-12', '2027-01']);
  assert.equal(countsForChoices('2026-12-12'), null);
  const look = { incomeWindows: { salary: { from: 24, to: 5 } } };
  const salary = { ...empty(new Date(2026, 11, 24), 'income'), bucketId: 'salary', itemId: 'pay', day: '2026-12-24' };
  assert.equal(defaultForMonth(salary, look), '2027-01');
  assert.equal(defaultForMonth({ ...salary, day: '2026-12-20' }, look), null);
  assert.equal(defaultForMonth({ ...salary, day: '2027-01-04' }, look), null);
  assert.equal(countsFor({ day: '2026-12-24', forMonth: '2027-01' }), '2027-01');
  assert.equal(countsFor({ day: '2026-12-24', forMonth: null }), '2026-12');
});

const LOOK_GAP: EntryLookups = { ...LOOK, unexplained: [{ id: gapId('mtn'), walletId: 'mtn', name: 'Unexplained in MTN', amount: -7000 }] };

test('spending can explain money a balance check found missing, up to what is missing', () => {
  const d = { ...withBasket({ ...emptyEntry(NOW), amount: '7000', fromId: gapId('mtn') }, null), categoryId: 'eating' };
  assert.equal(entryProblem(d, LOOK_GAP), null);
  assert.equal(entryWalletName(LOOK_GAP, gapId('mtn')), 'Unexplained in MTN');
  // The wallet keeps what was counted.
  assert.equal(balanceAfter(d, LOOK_GAP), null);
  assert.equal(entryProblem({ ...d, amount: '7100' }, LOOK_GAP), `Only ${fcfa(7000)} is missing there. Record the rest from the wallet itself.`);
  const moved = { ...emptyEntry(NOW, 'transfer'), amount: '5000', fromId: gapId('mtn'), toId: 'mtn' };
  assert.equal(entryProblem(moved, LOOK_GAP), 'Unexplained money can only be explained by spending or income.');
});

test('charges come out of the wallet on top of the amount, on money going out only', () => {
  const d = { ...withBasket({ ...emptyEntry(NOW), amount: '1000', charge: '50', fromId: 'mtn' }, null), categoryId: 'eating' };
  const mtn = LOOK.wallets.find((w) => w.id === 'mtn')!.balance;
  assert.equal(balanceAfter(d, LOOK)!.balance, mtn - 1050);
  assert.equal(balanceAfter({ ...withType(d, 'income'), toId: 'mtn', charge: '50', amount: '1000' }, LOOK)!.balance, mtn + 1000);
  assert.match(entryProblem({ ...d, amount: String(mtn) }, LOOK) ?? '', /has only/);
});
