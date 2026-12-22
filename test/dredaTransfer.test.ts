// "Bring your Dreda data" against Dreda's golden package
// (test/fixtures/dreda-transfer-v1, from Dreda's feat/dredda-transfer).
// Zip bytes depend on the time zone the zip was made in, so they are never
// compared: the files inside and the manifest's SHA-256 values are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { Timestamp } from 'firebase/firestore';
import {
  BATCH_LIMIT,
  buildTransfer,
  decodeValue,
  batchesOf,
  canonical,
  CHANGED_FILE,
  checkImport,
  decodeRows,
  encodeValue,
  IMPORT_FIELDS,
  NOT_WRITTEN,
  planWrites,
  proveImport,
  proofCsv,
  readTransferPackage,
  readZip,
  sha256Hex,
  transferControls,
  transferWarnings,
  WRITE_ORDER,
  type DreddaHolds,
  type Encoded,
  type HeldDoc,
  type TransferDoc,
  type TransferPackage,
} from '../src/entities/Money/model/dredaTransfer';
import { crc32, zip } from '../src/entities/Money/model/exportData';

const DIR = join(__dirname, 'fixtures', 'dreda-transfer-v1');
const ZIP = new Uint8Array(readFileSync(join(DIR, 'dreda-transfer-2026-12-21.zip')));
const UID = 'dredda-user';
const BATCH = 'batch-1';
const EMPTY: DreddaHolds = { timeZone: null, currency: null, docs: [] };
const DEFAULTS = { timeZone: 'Africa/Douala' };
const makers = { timestamp: (s: number, ns: number) => new Timestamp(s, ns), reference: (path: string) => ({ type: 'document', path, firestore: {} }) };

async function golden(): Promise<TransferPackage> {
  const read = await readTransferPackage(ZIP);
  assert.ok(read.ok, read.ok ? '' : read.problem);
  return read.pkg;
}

/** What Dredda would hold after writing the plan: each write read back and encoded. */
const held = (writes: { path: string; collection: string; data: Record<string, unknown> }[]): HeldDoc[] =>
  writes.map((w) => {
    const parts = w.path.split('/');
    return { path: w.path, collection: w.collection, id: parts[parts.length - 1], parentId: parts.length > 2 ? parts[parts.length - 3] : null, encoded: encodeValue(w.data) as { [k: string]: Encoded } };
  });

test('the golden zip: 27 entries, every file read and its SHA-256 checked, 55 records', async () => {
  const pkg = await golden();
  assert.equal(pkg.entries, 27);
  assert.equal(pkg.manifest.files.length, 26);
  assert.equal(pkg.rows.length, 55);
  // The files inside the zip are the package's own files, byte for byte.
  const inside = new Map((await readZip(ZIP)).map((e) => [e.name, e.bytes]));
  for (const name of readdirSync(join(DIR, 'package'))) {
    const bytes = new Uint8Array(readFileSync(join(DIR, 'package', name)));
    assert.deepEqual(inside.get(name), bytes, name);
    const listed = pkg.manifest.files.find((f) => f.path === name);
    if (listed) assert.equal(await sha256Hex(bytes), listed.sha256, name);
  }
  assert.deepEqual(pkg.manifest.warnings, [{ kind: 'no_ref', path: 'transactions/t-market', field: 'ref', detail: 'This record has no ref yet.' }]);
});

test('every record decodes; $ns keeps the exact nanoseconds', async () => {
  const pkg = await golden();
  const docs = decodeRows(pkg.rows, makers);
  assert.equal(docs.length, 55);
  const rent = docs.find((d) => d.path === 'goals/g-bills/lineItems/li-rent')!;
  const created = rent.data.createdAt as Timestamp;
  assert.ok(created instanceof Timestamp);
  assert.equal(created.nanoseconds, 123456789);
  assert.equal(created.seconds, Date.parse('2026-06-01T08:00:00Z') / 1000);
  // Encoding again gives the Record cell back, exactly.
  for (const [i, d] of docs.entries()) assert.equal(JSON.stringify(encodeValue(d.data)), pkg.rows[i].cell, d.path);
});

test('a changed byte is refused, and so is a missing or extra file', async () => {
  const entries = await readZip(ZIP);
  const rezip = (list: { name: string; bytes: Uint8Array }[]) => zip(list, new Date(2026, 11, 21, 12));
  const changed = entries.map((e) => (e.name === 'transactions.csv' ? { ...e, bytes: e.bytes.map((b, i) => (i === 200 ? b ^ 1 : b)) } : e));
  for (const bad of [changed, entries.filter((e) => e.name !== 'debts.csv'), [...entries, { name: 'extra.csv', bytes: new Uint8Array([1]) }]]) {
    const read = await readTransferPackage(rezip(bad));
    assert.deepEqual(read, { ok: false, problem: CHANGED_FILE });
  }
  // The same files zipped again (other entry times) are still the same file.
  assert.ok((await readTransferPackage(rezip(entries))).ok);
  // Not a zip, or a zip that is not Dreda's.
  assert.match((await readTransferPackage(new Uint8Array([1, 2, 3]))).ok ? '' : 'not', /not/);
  assert.equal(crc32(new Uint8Array()), 0);
});

test('a re-zipped file with deflated entries is read', async () => {
  const entries = await readZip(ZIP);
  // A minimal deflating zip writer for the test: method 8, sizes in the headers.
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const packed = new Uint8Array(deflateRawSync(e.bytes));
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(8, 8, true);
    head.setUint32(14, crc32(e.bytes), true);
    head.setUint32(18, packed.length, true);
    head.setUint32(22, e.bytes.length, true);
    head.setUint16(26, name.length, true);
    parts.push(new Uint8Array(head.buffer), name, packed);
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(10, 8, true);
    dir.setUint32(16, crc32(e.bytes), true);
    dir.setUint32(20, packed.length, true);
    dir.setUint32(24, e.bytes.length, true);
    dir.setUint16(28, name.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);
    offset += 30 + name.length + packed.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, central.reduce((s, p) => s + p.length, 0), true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const bytes = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of all) {
    bytes.set(p, at);
    at += p.length;
  }
  const read = await readTransferPackage(bytes, { inflate: async (raw) => new Uint8Array(inflateRawSync(raw)) });
  assert.ok(read.ok);
  assert.equal(read.ok && read.pkg.rows.length, 55);
});

test('the Check step on a fresh account: counts, the one warning, nothing stops it', async () => {
  const pkg = await golden();
  const check = checkImport(pkg, EMPTY, DEFAULTS);
  assert.equal(Object.values(check.counts).reduce((s, n) => s + n, 0), 55);
  assert.equal(check.counts.transactions, 8);
  assert.equal(check.counts.refs, 3);
  assert.deepEqual(check.warnings.map((w) => [w.kind, w.path]), [['no_ref', 'transactions/t-market']]);
  assert.match(check.warnings[0].words, /no record ID/);
  assert.deepEqual(check.blockers, []);
  // Six records from before Dreda's rules asked for today's shape: listed, brought in as they are.
  assert.deepEqual([...new Set(check.older.map((o) => o.path))], ['allocations/al-1', 'overspendJustifications/oj-1', 'transactionTemplates/tt-1', 'plannedPayments/pp-1', 'budgetMonths/2026-11', 'paymentQueue/pq-1']);
  assert.equal(check.fresh, true);
  assert.equal(check.alongside, false);
  assert.deepEqual(check.notWritten, { budgetRules: 1, budgetPlans: 1 });
});

test('every link in the golden package resolves, and its controls equal the manifest', async () => {
  const pkg = await golden();
  const docs = decodeRows(pkg.rows, makers);
  const by = new Map<string, TransferDoc[]>();
  for (const d of docs) by.set(d.collection, [...(by.get(d.collection) ?? []), d]);
  assert.deepEqual(
    transferWarnings(by).filter((w) => w.kind !== 'no_ref'),
    [],
  );
  const c = transferControls(by, { stats: [], statsMonthly: [], statsBudgetProgress: [] }, pkg.manifest.timeZone);
  const w = pkg.manifest.controls;
  assert.deepEqual([c.wallets, c.debts, c.months, c.baskets], [w.wallets, w.debts, w.months, w.baskets]);
});

test('the plan of writes: every record once, in order, only createdBy, uid and dredaImport changed', async () => {
  const pkg = await golden();
  const docs = decodeRows(pkg.rows, makers);
  const plan = planWrites(docs, checkImport(pkg, EMPTY, DEFAULTS), UID, BATCH);
  const expected = pkg.rows.filter((r) => !NOT_WRITTEN.has(r.collection));
  assert.equal(plan.writes.length, 53);
  assert.deepEqual(new Set(plan.writes.map((w) => w.path)).size, 53);
  assert.deepEqual([...plan.writes.map((w) => w.path)].sort(), expected.map((r) => r.path).sort());
  const ranks = plan.writes.map((w) => WRITE_ORDER.indexOf(w.collection));
  assert.ok(ranks.every((r, i) => r >= 0 && (i === 0 || r >= ranks[i - 1])));
  assert.equal(plan.writes[0].collection, 'settings');
  assert.equal(plan.writes.at(-1)!.collection, 'refs');
  for (const w of plan.writes) {
    const row = pkg.rows.find((r) => r.path === w.path)!;
    const after = encodeValue(w.data) as { [k: string]: Encoded };
    assert.equal(canonical(after), canonical(row.encoded), w.path);
    const changed = [...new Set([...Object.keys(after), ...Object.keys(row.encoded)])].filter((k) => JSON.stringify(after[k]) !== JSON.stringify(row.encoded[k]));
    assert.ok(changed.every((k) => (IMPORT_FIELDS as readonly string[]).includes(k)), `${w.path}: ${changed.join(', ')}`);
    assert.equal(w.data.dredaImport, BATCH);
    if ('createdBy' in w.data) assert.equal(w.data.createdBy, UID);
    if ('uid' in w.data) assert.equal(w.data.uid, UID);
  }
  assert.equal(plan.writes.find((w) => w.path === 'reconciliations/' + pkg.rows.find((r) => r.collection === 'reconciliations')!.id)!.data.uid, UID);
  assert.ok(batchesOf(plan.writes).every((b) => b.length <= BATCH_LIMIT));
  assert.deepEqual(batchesOf([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test('after writing, every count, balance, debt, month and record agrees', async () => {
  const pkg = await golden();
  const plan = planWrites(decodeRows(pkg.rows, makers), checkImport(pkg, EMPTY, DEFAULTS), UID, BATCH);
  const proof = proveImport({ manifest: pkg.manifest, rows: pkg.rows, after: held(plan.writes), now: new Date('2026-12-21T12:00:00Z') });
  const notStats = proof.lines.filter((l) => l.group !== 'stats');
  assert.deepEqual(notStats.filter((l) => !l.ok), []);
  assert.equal(proof.lines.filter((l) => l.group === 'count').length, 26);
  assert.equal(proof.lines.filter((l) => l.group === 'record').length, 24);
  // Dreda's stored stats against the rebuilt ones: balance and November agree.
  const stat = (label: string) => proof.lines.find((l) => l.label === label)!;
  assert.deepEqual([stat('Total balance').expected, stat('Total balance').ok], ['255400', true]);
  assert.ok(stat('2026-11 income').ok && stat('2026-11 money out').ok && stat('2026-11 spent in rent').ok);
  // The golden package's old budget rule progress for September has no September entries behind it.
  assert.deepEqual(proof.differences.map((d) => d.label), ['2026-09 old budget rule br-1, spent']);
  assert.match(proofCsv(proof, { exportId: pkg.manifest.exportId, batchId: BATCH, at: new Date(0) }), /^\ufeffExport,6f1c2b8e/);
});

test('a second run skips everything', async () => {
  const pkg = await golden();
  const first = planWrites(decodeRows(pkg.rows, makers), checkImport(pkg, EMPTY, DEFAULTS), UID, BATCH);
  const again = checkImport(pkg, { timeZone: 'Africa/Douala', currency: 'XAF', docs: held(first.writes) }, DEFAULTS);
  assert.deepEqual(again.blockers, []);
  assert.equal(again.skip.length, 53);
  assert.equal(again.alongside, false);
  assert.equal(planWrites(decodeRows(pkg.rows, makers), again, UID, 'batch-2').writes.length, 0);
});

test('a record already in Dredda with other content stops the import', async () => {
  const pkg = await golden();
  const first = held(planWrites(decodeRows(pkg.rows, makers), checkImport(pkg, EMPTY, DEFAULTS), UID, BATCH).writes);
  const changed = first.map((d) => (d.path === 'transactions/t-rent' ? { ...d, encoded: { ...d.encoded, amount: 140000 } } : d));
  const check = checkImport(pkg, { timeZone: 'Africa/Douala', currency: 'XAF', docs: changed }, DEFAULTS);
  assert.deepEqual(check.blockers.map((b) => [b.kind, b.path]), [['clash', 'transactions/t-rent']]);
});

test("exchange rates every account already has never stop the import: Dreda's take their place", async () => {
  const pkg = await golden();
  const usd: HeldDoc = { path: 'exchangeRates/USD', collection: 'exchangeRates', id: 'USD', parentId: null, encoded: { rateToBase: 605, notes: 'Market rate' } };
  const check = checkImport(pkg, { timeZone: 'Africa/Douala', currency: 'XAF', docs: [usd] }, DEFAULTS);
  assert.deepEqual(check.blockers, []);
  assert.deepEqual(check.replaced, ['exchangeRates/USD']);
  assert.ok(planWrites(decodeRows(pkg.rows, makers), check, UID, BATCH).writes.some((w) => w.path === 'exchangeRates/USD'));
});

test('an account in use with another time zone or currency stops; a record the rules refuse is listed', async () => {
  const pkg = await golden();
  const mine: HeldDoc = { path: 'transactions/mine', collection: 'transactions', id: 'mine', parentId: null, encoded: { amount: 500, accountId: 'w1', direction: 'Outflow', date: { $ts: '2026-12-01T10:00:00.000Z' } } };
  const wallet: HeldDoc = { path: 'accounts/w1', collection: 'accounts', id: 'w1', parentId: null, encoded: { name: 'Mine', currentBalance: 0 } };
  const check = checkImport(pkg, { timeZone: 'Europe/London', currency: 'EUR', docs: [mine, wallet] }, DEFAULTS);
  assert.deepEqual(check.blockers.map((b) => b.kind), ['zone', 'currency']);
  assert.equal(check.alongside, true);

  const zero = { ...pkg, rows: pkg.rows.map((r) => (r.path === 'transactions/t-save' ? { ...r, encoded: { ...r.encoded, amount: 0 } } : r)) };
  const refused = checkImport(zero, EMPTY, DEFAULTS).blockers;
  assert.deepEqual(refused.map((b) => b.path), ['transactions/t-save']);
  assert.match(refused[0].message, /\(transactions\.csv, line \d+\): amount must be a number above 0/);
});

test('alongside: doubles listed, starter wallets and categories with a Dreda twin archived, Unaccounted merged', async () => {
  const pkg = await golden();
  const docs: HeldDoc[] = [
    { path: 'accounts/starter-cash', collection: 'accounts', id: 'starter-cash', parentId: null, encoded: { name: 'cash', currentBalance: 0, archived: false } },
    { path: 'categories/starter-rent', collection: 'categories', id: 'starter-rent', parentId: null, encoded: { name: 'Rent', transactionType: 'Expense', archived: false } },
    { path: 'accounts/unjustified', collection: 'accounts', id: 'unjustified', parentId: null, encoded: { name: 'Unaccounted money', currentBalance: 0, isSystemWallet: true } },
    { path: 'accounts/w1', collection: 'accounts', id: 'w1', parentId: null, encoded: { name: 'Mine', currentBalance: 0 } },
    { path: 'transactions/mine', collection: 'transactions', id: 'mine', parentId: null, encoded: { amount: 150000, accountId: 'momo', direction: 'Outflow', date: { $ts: '2026-11-03T10:00:00.000Z' } } },
  ];
  const check = checkImport(pkg, { timeZone: 'Africa/Douala', currency: 'XAF', docs }, DEFAULTS);
  assert.deepEqual(check.blockers, []);
  assert.deepEqual(check.archive.map((a) => [a.path, a.dreda]), [['accounts/starter-cash', 'accounts/cash'], ['categories/starter-rent', 'categories/rent']]);
  assert.equal(check.mergeUnaccounted, true);
  assert.equal(check.alongside, true);
  assert.deepEqual(check.doubles.map((d) => [d.path, d.held]), [['transactions/t-rent', 'transactions/mine']]);
});

test("a data fix whose ID means another fix in Dredda stops the import; Dreda's own fixes come across", async () => {
  const pkg = await golden();
  assert.deepEqual(checkImport(pkg, EMPTY, DEFAULTS).blockers, []);
  const clash = { ...pkg, rows: pkg.rows.map((r) => (r.collection === 'migrations' ? { ...r, id: 'flowTypesV1', path: 'migrations/flowTypesV1', encoded: { ...r.encoded, version: 2 } } : r)) };
  const b = checkImport(clash, EMPTY, DEFAULTS).blockers;
  assert.deepEqual(b.map((x) => x.kind), ['migration']);
  assert.match(b[0].message, /flowTypesV1 is version 2/);
});

test("Dredda's own writer remakes the golden package's files exactly, from the same records", async () => {
  const source = JSON.parse(readFileSync(join(DIR, 'source.json'), 'utf8')) as { exportId: string; exportedAt: string; appVersion: string; docs: { path: string; data: Encoded }[] };
  const docs = source.docs.map((d) => ({ path: d.path, data: decodeValue(d.data, makers) as Record<string, unknown> }));
  const built = await buildTransfer({ docs, exportId: source.exportId, exportedAt: new Date(source.exportedAt), appVersion: source.appVersion });
  assert.equal(built.fileName, 'dreda-transfer-2026-12-21.zip');
  for (const f of built.files) assert.deepEqual(f.bytes, new Uint8Array(readFileSync(join(DIR, 'package', f.name))), f.name);
});

test('a Full backup holds the Dredda collections too and comes back through the import', async () => {
  const pkg = await golden();
  const docs = decodeRows(pkg.rows, makers).map((d) => ({ path: d.path, data: d.data }));
  // An investment basket: the mark, its item's investment, and the investment's own way back (basketInvestments.ts).
  const basket = docs.find((d) => /^goals\/[^/]+$/.test(d.path) && d.path !== 'goals/debt-repayments')!;
  const item = docs.find((d) => d.path.startsWith(`${basket.path}/lineItems/`))!;
  Object.assign(basket.data, { investment: true });
  Object.assign(item.data, { investmentId: 'inv-1' });
  docs.push(
    { path: 'investments/inv-1', data: { name: 'Njangi', startDate: new Timestamp(1790000000, 0), missed: [], amount: 50000, basketItem: { bucketId: 'b-farm', itemId: 'i-hens' } } },
    { path: 'exchanges/x-1', data: { fromAmount: 100, fromCurrency: 'EUR', toAmount: 65000, toCurrency: 'XAF', date: new Timestamp(1790000000, 0) } },
    { path: 'rateHistory/2026-12-20', data: { day: '2026-12-20', rates: { EUR: 655.96 } } },
  );
  const built = await buildTransfer({ docs, exportId: 'backup-1', exportedAt: new Date('2026-12-21T12:00:00Z'), appVersion: 'dredda', dredda: true });
  assert.ok(built.fileName.startsWith('dredda-backup-'));
  assert.deepEqual(built.manifest.files.slice(-4).map((f) => f.collection), ['investments', 'exchanges', 'rateHistory', 'refs']);
  const read = await readTransferPackage(built.zip);
  assert.ok(read.ok);
  if (!read.ok) return;
  assert.equal(read.pkg.rows.length, 58);
  const check = checkImport(read.pkg, EMPTY, DEFAULTS);
  assert.deepEqual(check.blockers, []);
  const plan = planWrites(decodeRows(read.pkg.rows, makers), check, UID, BATCH);
  assert.equal(plan.counts.investments, 1);
  const written = (end: string) => plan.writes.find((w) => w.path.endsWith(end))!.data as Record<string, unknown>;
  assert.deepEqual([written(basket.path).investment, written(item.path).investmentId, written('investments/inv-1').basketItem], [true, 'inv-1', { bucketId: 'b-farm', itemId: 'i-hens' }]);
  const proof = proveImport({ manifest: read.pkg.manifest, rows: read.pkg.rows, after: held(plan.writes), now: new Date('2026-12-21T12:00:00Z') });
  assert.deepEqual(proof.differences.filter((d) => d.group !== 'stats'), []);
});
