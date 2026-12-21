// Filter groups (build brief C1), with the design's example:
// Kind is Not planned, and (Wallet is MTN Mobile Money or Wallet is Cash bag).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyQuery, deserialize, serialize, type ListQuery, type Rule } from '../src/core/shared/listQuery/engine';
import { ledgerFields, LEDGER_DEFAULTS } from '../src/entities/Money/model/ledgerFields';
import { SAMPLE_LOOKUPS, sampleLedger } from '../src/entities/Money/api/sampleLedger';
import { addGroup, addTreeRule, removeTreeRule, setJoin, treeLabel, treeShortLabel, treeOf, updateTreeRule, withTree } from '../src/features/SortAndFilter/model/filterTree';

const fields = ledgerFields(SAMPLE_LOOKUPS);
const rows = sampleLedger();
const now = new Date(2026, 11, 15, 10);
const rule = (id: string, field: string, value: string[]): Rule => ({ id, kind: 'rule', field, op: 'any_of', value });
const money = (n: number) => String(n);

const design: ListQuery = withTree(LEDGER_DEFAULTS, {
  join: 'and',
  items: [rule('k', 'kind', ['notPlanned']), { id: 'g', join: 'or', items: [rule('w1', 'method', ['mtn']), rule('w2', 'method', ['cash'])] }],
});

test('the design example: not planned, and MTN Mobile Money or Cash bag', () => {
  const shown = applyQuery(rows, design, fields, now);
  assert.ok(shown.length > 0);
  for (const r of shown) {
    assert.equal(r.plan, 'Unplanned');
    assert.ok(['mtn', 'cash'].includes(r.walletIds[0]));
  }
  const expected = rows.filter((r) => r.plan === 'Unplanned' && ['mtn', 'cash'].includes(r.walletIds[0])).map((r) => r.id);
  assert.deepEqual(shown.map((r) => r.id).sort(), expected.sort());
});

test('the joining words switch: or at the top, and inside the group', () => {
  const orTop = setJoin(design, null, 'or');
  const shown = applyQuery(rows, orTop, fields, now);
  assert.ok(shown.every((r) => r.plan === 'Unplanned' || ['mtn', 'cash'].includes(r.walletIds[0])));
  const andGroup = setJoin(design, 'g', 'and');
  assert.deepEqual(applyQuery(rows, andGroup, fields, now), [], 'one wallet cannot be both');
});

test("Dreda keeps its flat filters: the top level when it is joined by and", () => {
  assert.deepEqual(design.filters.map((r) => r.id), ['k']);
  assert.deepEqual(setJoin(design, null, 'or').filters, []);
});

test('the bar says the whole rule in one chip', () => {
  assert.equal(treeLabel(design, fields, now, money), 'Not planned, and MTN Mobile Money or Cash bag');
  assert.equal(treeShortLabel(design), '2 filters, one is a group');
});

test('building it: add a group, a filter to it, remove one; saved and read back', () => {
  const wallet = fields.find((f) => f.id === 'method')!;
  let q = addGroup(LEDGER_DEFAULTS, wallet);
  const group = treeOf(q).items[0] as { id: string; items: Rule[] };
  q = addTreeRule(q, wallet, group.id);
  const [a, b] = (treeOf(q).items[0] as { items: Rule[] }).items;
  q = updateTreeRule(q, a.id, { value: ['mtn'] });
  q = removeTreeRule(q, b.id);
  assert.equal((treeOf(q).items[0] as { items: Rule[] }).items.length, 1);
  const back = deserialize(serialize(q))!;
  assert.deepEqual(back.filterTree, q.filterTree);
  assert.equal(deserialize(JSON.stringify({ ...q, filterTree: { join: 'maybe', items: [] } }))!.filterTree, null, 'a tree of the wrong shape is ignored');
});
