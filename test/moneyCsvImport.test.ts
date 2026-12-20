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
  const fallback = readRows(f, guessFields(f.headers), { ...ctx, fallbackWalletId: 'mtn' });
  assert.equal(fallback.rows.find((r) => r.importId === 'A3')!.walletId, 'mtn');
});
