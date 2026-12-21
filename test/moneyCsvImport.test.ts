// Import data: reading a CSV statement, as drawn (36 new, 3 already, 3 repeats).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_EXISTING, sampleStatement } from '../src/entities/Money/api/sampleImport';
import { checkRows, csvFile, fileLine, guessFields, matchProblem, parseAmount, parseCsv, readRows, rowsToAdd, skippedWords, spanWords } from '../src/entities/Money/model/csvImport';

const ctx = {
  wallets: [
    { id: 'mtn', name: 'MTN Mobile Money' },
    { id: 'everyday', name: 'Everyday' },
  ],
  categories: [{ id: 'cat-phone', name: 'Phone', type: 'Expense' }],
  fallbackWalletId: null,
  today: { y: 2026, m: 12, d: 15 },
};

test('CSV cells: quotes, semicolons and line endings', () => {
  assert.deepEqual(parseCsv('a,b\r\n"1,5","say ""hi"""\n\n'), [['a', 'b'], ['1,5', 'say "hi"']]);
  assert.deepEqual(parseCsv('\ufeffDate;Montant\n01/12/2026;2 000\n'), [['Date', 'Montant'], ['01/12/2026', '2 000']]);
});

test('amounts in the ways statements write them', () => {
  const cases: [string, number | null][] = [['2000', 2000], ['2 000', 2000], ['2,000.50', 2000.5], ['2.000,50', 2000.5], ['1.250.000', 1250000], ['12,5', 12.5], ['-1500', -1500], ['(1 500)', -1500], ['XAF 2 000', 2000], ['1500-', -1500], ['abc', null], ['', null]];
  for (const [text, n] of cases) assert.equal(parseAmount(text), n, text);
});

test('the design file: columns guessed, 42 rows, 6 columns', () => {
  const f = csvFile('mtn-statement-december.csv', sampleStatement())!;
  assert.equal(fileLine(f), '42 rows, 6 columns');
  const fields = guessFields(f.headers);
  assert.deepEqual(fields, ['id', 'date', 'name', 'out', 'in', 'wallet']);
  assert.equal(matchProblem(fields, false), null);
  assert.equal(matchProblem(['date', 'name'], true), 'Choose the column with the amount, or the money out and money in columns.');
  assert.equal(matchProblem(['date', 'amount', 'amount'], true), 'Two columns are matched to Amount, minus is money out. Keep one.');
});

test('rows are read, then checked against Dredda', () => {
  const f = csvFile('s.csv', sampleStatement())!;
  const { rows, problems } = readRows(f, guessFields(f.headers), ctx);
  assert.equal(problems.length, 0);
  const airtime = rows.find((r) => r.importId === 'MP261214.1205')!;
  assert.deepEqual([airtime.day, airtime.minutes, airtime.amount, airtime.direction, airtime.walletId], ['2026-12-14', 725, 2000, 'Outflow', 'mtn']);
  assert.equal(rows.find((r) => r.name === 'From Paul')!.direction, 'Inflow');
  const c = checkRows(rows, SAMPLE_EXISTING);
  assert.deepEqual([c.fresh.length, c.already.length, c.repeats.length], [36, 3, 3]);
  assert.deepEqual(c.repeats.map((r) => r.name).sort(), ['Airtime', 'Eating out', 'Phone data']);
  assert.equal(rowsToAdd(c, new Set([c.repeats[0].line])).length, 37);
  assert.equal(spanWords(rowsToAdd(c, new Set()).map((r) => r.day)), 'from 1 to 14 December');
  assert.equal(skippedWords(3, 3, 0), '6 rows were skipped: 3 already in Dredda and 3 repeats.');
});

test('a row that cannot be read says why, and the same ID twice in a file is added once', () => {
  const f = csvFile('x.csv', 'ID,Date,Amount,Wallet\nA1,31/02/2026,500,Everyday\nA2,01/12/2026,lots,Everyday\nA3,01/12/2026,500,Savings\nA4,01/12/2026,-500,Everyday\nA4,01/12/2026,-500,Everyday\n')!;
  const { rows, problems } = readRows(f, guessFields(f.headers), ctx);
  assert.deepEqual(problems.map((p) => p.line), [2, 3, 4]);
  assert.match(problems[2].message, /no wallet called "Savings"/);
  const c = checkRows(rows, []);
  assert.deepEqual([c.fresh.length, c.already.length], [1, 1]);
  // A wallet the file names but Dredda does not know stays a problem, even with a fallback.
  const fallback = readRows(f, guessFields(f.headers), { ...ctx, fallbackWalletId: 'mtn' });
  assert.equal(fallback.rows.find((r) => r.importId === 'A3'), undefined);
  assert.match(fallback.problems.find((p) => p.line === 4)!.message, /no wallet called "Savings"/);
});

test('the fallback wallet takes only rows with no wallet', () => {
  const f = csvFile('x.csv', 'ID,Date,Amount,Wallet\nB1,01/12/2026,-500,\nB2,01/12/2026,-700,Everyday\n')!;
  const { rows, problems } = readRows(f, guessFields(f.headers), { ...ctx, fallbackWalletId: 'mtn' });
  assert.deepEqual(problems, []);
  assert.deepEqual(rows.map((r) => r.walletId), ['mtn', 'everyday']);
  assert.match(readRows(f, guessFields(f.headers), ctx).problems[0].message, /There is no wallet\./);
});

test('a Type column sets the direction; the sign counts only without one', () => {
  const f = csvFile('t.csv', 'Date,Type,Amount,Wallet,To wallet\n01/12/2026,Expense,500,Everyday,\n01/12/2026,Income,-800,Everyday,\n01/12/2026,,-300,Everyday,\n01/12/2026,Transfer,900,Everyday,MTN Mobile Money\n01/12/2026,Savings,400,Everyday,MTN Mobile Money\n01/12/2026,Savings,200,Everyday,\n01/12/2026,Transfer,100,Everyday,\n01/12/2026,Gift,100,Everyday,\n')!;
  const fields = guessFields(f.headers);
  assert.deepEqual(fields, ['date', 'type', 'amount', 'wallet', 'to']);
  const { rows, problems } = readRows(f, fields, ctx);
  assert.deepEqual(
    rows.map((r) => [r.direction, r.amount, Boolean(r.transfer), Boolean(r.transfer?.savings || r.savings)]),
    [
      ['Outflow', 500, false, false],
      ['Inflow', 800, false, false],
      ['Outflow', 300, false, false],
      ['Outflow', 900, true, false],
      ['Outflow', 400, true, true],
      ['Outflow', 200, false, true],
    ],
  );
  assert.deepEqual(problems.map((p) => p.message), ['A transfer needs a To wallet.', 'The type "Gift" is not Expense, Income, Transfer or Savings.']);
});

test('columns ending in ID are never guessed as the wallet, To wallet or category', () => {
  assert.deepEqual(guessFields(['Wallet ID', 'To wallet ID', 'Category ID', 'Basket ID', 'Item ID', 'Debt ID', 'Wallet', 'Category']), ['skip', 'skip', 'skip', 'skip', 'skip', 'skip', 'wallet', 'category']);
  assert.deepEqual(guessFields(['Transaction ID', 'Wallet ID']), ['id', 'skip']);
});

test("Dreda's money workbook Transactions sheet: an expense stays an expense, in its wallet, with its category", () => {
  const header = 'ID,Date,Time,Type,Amount,Wallet ID,Wallet,To wallet ID,To wallet,Basket ID,Basket,Item ID,Item,Category ID,Category,Description,Paid from line ID,Paid from line,Linked by,Debt ID,Unplanned,Month,Week,Last changed,Action';
  const row = 'TX-a1,14/12/2026,12:05,Expense,2000,AC-m1,MTN Mobile Money,,,BK-1,Phone,IT-1,Airtime,CT-1,Phone,Airtime,BI-1,Salary,Basket,,No,2026-12,51,14/12/2026 12:06,';
  const f = csvFile('Transactions.csv', `${header}\n${row}\n`)!;
  const fields = guessFields(f.headers);
  const at = (h: string) => fields[f.headers.indexOf(h)];
  assert.deepEqual([at('ID'), at('Date'), at('Time'), at('Type'), at('Amount'), at('Wallet'), at('To wallet'), at('Category'), at('Description')], ['id', 'date', 'time', 'type', 'amount', 'wallet', 'to', 'category', 'name']);
  for (const h of ['Wallet ID', 'To wallet ID', 'Category ID', 'Basket ID', 'Item ID', 'Debt ID']) assert.equal(at(h), 'skip', h);
  assert.equal(matchProblem(fields, false), null);
  const { rows, problems } = readRows(f, fields, ctx);
  assert.deepEqual(problems, []);
  assert.deepEqual([rows[0].importId, rows[0].day, rows[0].minutes, rows[0].direction, rows[0].amount, rows[0].walletId, rows[0].categoryId, rows[0].transfer], ['TX-a1', '2026-12-14', 725, 'Outflow', 2000, 'mtn', 'cat-phone', undefined]);
});

test('a category Dredda does not know is listed once, to create or leave blank', () => {
  const f = csvFile('c.csv', 'Date,Amount,Wallet,Category\n01/12/2026,-500,Everyday,Snacks\n02/12/2026,-300,Everyday,snacks\n03/12/2026,900,Everyday,Snacks\n04/12/2026,-100,Everyday,Phone\n')!;
  const { rows, newCategories } = readRows(f, guessFields(f.headers), ctx);
  assert.deepEqual(newCategories, [{ name: 'Snacks', type: 'Expense' }, { name: 'Snacks', type: 'Income' }]);
  assert.deepEqual(rows.map((r) => [r.categoryId, r.newCategory?.type ?? null]), [[null, 'Expense'], [null, 'Expense'], [null, 'Income'], ['cat-phone', null]]);
});

test('a frozen wallet is matched, and its rows are listed, not added', () => {
  const frozenCtx = { ...ctx, wallets: [...ctx.wallets, { id: 'old', name: 'Old bank', frozen: true }] };
  const f = csvFile('f.csv', 'ID,Date,Amount,Wallet,To wallet\nF1,01/12/2026,-500,Old bank,\nF2,01/12/2026,-500,Everyday,Old bank\nF3,01/12/2026,-500,Everyday,\n')!;
  const { rows, problems } = readRows(f, guessFields(f.headers), frozenCtx);
  assert.deepEqual(problems, []);
  const c = checkRows(rows, []);
  assert.deepEqual(c.frozen.map((r) => r.importId), ['F1', 'F2']);
  assert.deepEqual(rowsToAdd(c, new Set()).map((r) => r.importId), ['F3']);
  assert.equal(skippedWords(0, 0, 0, 2), '2 rows were skipped: 2 for a frozen wallet.');
});

const twoCurrencies = {
  ...ctx,
  wallets: [
    { id: 'mtn', name: 'MTN Mobile Money', currency: 'XAF' },
    { id: 'everyday', name: 'Everyday', currency: 'XAF' },
    { id: 'usd', name: 'Dollar account', currency: 'USD' },
  ],
};

test('a row with a To wallet is a transfer: amount sent, amount received and fee', () => {
  const f = csvFile('t.csv', 'ID,Date,Name,Money out,Money in,Wallet,To wallet,Amount received,Fee,Category,Note\nT1,02/12/2026 10:00,To MoMo,50000,,Everyday,MTN Mobile Money,,100,,\nT2,03/12/2026,Dollars,61000,,Everyday,Dollar account,100,,,\nT3,04/12/2026,Airtime,2000,,MTN Mobile Money,,,,Phone,\n')!;
  const fields = guessFields(f.headers);
  assert.deepEqual(fields, ['id', 'date', 'name', 'out', 'in', 'wallet', 'to', 'received', 'fee', 'category', 'note']);
  const { rows, problems } = readRows(f, fields, twoCurrencies);
  assert.deepEqual(problems, []);
  const [momo, dollars, airtime] = rows;
  assert.deepEqual([momo.walletId, momo.amount, momo.transfer], ['everyday', 50000, { toWalletId: 'mtn', received: 50000, fee: 100, toCurrency: null }]);
  assert.equal(momo.categoryId, null);
  assert.deepEqual(dollars.transfer, { toWalletId: 'usd', received: 100, fee: 0, toCurrency: 'USD' });
  assert.equal(airtime.transfer, undefined);
  assert.equal(airtime.categoryId, 'cat-phone');
});

test('a transfer that breaks the rules says why', () => {
  const f = csvFile('t.csv', 'Date,Amount,Wallet,To,Amount received,Fee\n01/12/2026,500,Everyday,Everyday,,\n01/12/2026,500,Everyday,Savings,,\n01/12/2026,61000,Everyday,Dollar account,,\n01/12/2026,500,Everyday,MTN Mobile Money,450,\n01/12/2026,500,Everyday,MTN Mobile Money,,lots\n')!;
  const { rows, problems } = readRows(f, guessFields(f.headers), twoCurrencies);
  assert.equal(rows.length, 0);
  assert.deepEqual(problems.map((p) => p.message), [
    'A transfer needs two different wallets.',
    'There is no wallet called "Savings".',
    'Everyday is in XAF and Dollar account in USD: give the amount received too.',
    'Both wallets are in the same currency, so the amount received must be the amount sent.',
    'The fee "lots" cannot be read.',
  ]);
  assert.equal(matchProblem(['date', 'amount', 'wallet', 'fee'], false), 'Choose the To wallet column too, or set the transfer columns to Not used.');
});

test('the Transfers sheet of Export data reads back as transfers, and repeats only match transfers', () => {
  const f = csvFile('transfers.csv', 'ID,Date,Name,Amount,From,To,Charge,Note\ntr-1,05/12/2026 09:00,Moved to MTN Mobile Money,20000,Everyday,MTN Mobile Money,150,\n')!;
  const fields = guessFields(f.headers);
  assert.deepEqual(fields, ['id', 'date', 'name', 'amount', 'wallet', 'to', 'fee', 'note']);
  const { rows } = readRows(f, fields, twoCurrencies);
  assert.deepEqual(rows[0].transfer, { toWalletId: 'mtn', received: 20000, fee: 150, toCurrency: null });
  // Already in Dredda by its own ID.
  assert.equal(checkRows(rows, [{ importId: null, docId: 'tr-1', day: '2026-12-05', amount: 20000, accountId: 'everyday', transfer: true }]).already.length, 1);
  // An expense of the same day, wallet and amount is not a repeat of a transfer.
  const noId = rows.map((r) => ({ ...r, importId: null }));
  assert.equal(checkRows(noId, [{ importId: null, day: '2026-12-05', amount: 20000, accountId: 'everyday' }]).fresh.length, 1);
  assert.equal(checkRows(noId, [{ importId: null, day: '2026-12-05', amount: 20000, accountId: 'everyday', transfer: true }]).repeats.length, 1);
});
