// Export data: ranges, tables, files, and a file Import data reads back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleLedger } from '../src/entities/Money/api/sampleLedger';
import { checkRows, csvFile, guessFields, readRows } from '../src/entities/Money/model/csvImport';
import { crc32, exportName, stamp, monthsIn, rangeWindow, sizeWords, toCsv, transactionsTable, transfersTable, xlsx, zip } from '../src/entities/Money/model/exportData';

const now = new Date(2026, 11, 16, 10);

test('date ranges', () => {
  assert.equal(rangeWindow('all', now), null);
  const last = rangeWindow('lastMonth', now)!;
  assert.deepEqual([last.from.getMonth(), last.from.getDate(), last.to.getMonth(), last.to.getDate()], [10, 1, 10, 30]);
  assert.equal(monthsIn('last12', now, null).length, 12);
  assert.deepEqual(monthsIn('thisYear', now, null).slice(-1), ['2026-12']);
  assert.deepEqual(monthsIn('all', now, new Date(2026, 9, 3)), ['2026-10', '2026-11', '2026-12']);
  assert.equal(exportName(now), 'dredda-export-16-12-2026');
  assert.deepEqual([sizeWords(512), sizeWords(86016), sizeWords(3 * 1024 * 1024)], ['512 bytes', '84 KB', '3.0 MB']);
});

test('CSV quotes what needs it', () => {
  const csv = toCsv({ name: 't', title: 'T', headers: ['A', 'B'], rows: [['x, y', 'say "hi"'], [1500, '']] });
  assert.equal(csv, '\ufeffA,B\r\n"x, y","say ""hi"""\r\n1500,\r\n');
});

test('an exported transactions file imports again without repeats', () => {
  const ledger = sampleLedger();
  const table = transactionsTable(ledger);
  assert.ok(table.rows.length > 0);
  assert.equal(table.rows.length + transfersTable(ledger).rows.length, ledger.length);
  const file = csvFile('t.csv', toCsv(table).replace(/^\ufeff/, ''))!;
  const fields = guessFields(file.headers);
  assert.deepEqual(fields.slice(0, 7), ['id', 'date', 'name', 'out', 'in', 'wallet', 'category']);
  const names = [...new Set(ledger.map((r) => r.wallet))].map((name, i) => ({ id: `w${i}`, name }));
  const { rows, problems } = readRows(file, fields, { wallets: names, categories: [], fallbackWalletId: null, today: { y: 2026, m: 12, d: 16 } });
  assert.equal(problems.length, 0);
  const existing = ledger.filter((r) => r.record === 'transaction').map((r) => ({ importId: null, docId: r.id, day: '', amount: 0, accountId: '' }));
  const c = checkRows(rows, existing);
  assert.deepEqual([c.fresh.length, c.already.length], [0, rows.length]);
});

test('the zip and the workbook are real zips', () => {
  const bytes = new TextEncoder().encode('hello');
  assert.equal(crc32(bytes), 0x3610a686);
  const z = zip([{ name: 'a.txt', bytes }]);
  assert.equal(new DataView(z.buffer).getUint32(0, true), 0x04034b50);
  // Stored, so the data sits after the 30-byte header and the name.
  assert.equal(new TextDecoder().decode(z.slice(35, 40)), 'hello');
  const book = xlsx([{ name: 'w', title: 'Wallets', headers: ['Wallet', 'Balance'], rows: [['Cash & bag', 35000]] }]);
  const text = new TextDecoder().decode(book);
  assert.match(text, /<sheet name="Wallets" sheetId="1" r:id="rId1"\/>/);
  assert.match(text, /Cash &amp; bag/);
  assert.match(text, /<v>35000<\/v>/);
});

test('the stamp is written in the Settings time zone, as Import data reads it', () => {
  const at = new Date('2026-12-14T11:05:00Z');
  assert.equal(stamp(at, 'Africa/Douala'), '14/12/2026 12:05');
  assert.equal(stamp(at, 'America/New_York'), '14/12/2026 06:05');
  assert.equal(stamp(new Date('2026-12-14T23:30:00Z'), 'Africa/Douala'), '15/12/2026 00:30');
});
