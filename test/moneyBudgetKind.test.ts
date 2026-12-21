// Planned, not planned, an emergency; expected or unexpected (build brief B2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetKindOf, emergencyAverage, kindsOfQuery, passesKinds, unplannedSplit } from '../src/entities/Money/model/budgetKind';

test('the kind of an entry', () => {
  assert.equal(budgetKindOf({ kind: 'expense', inBasket: true }), 'planned');
  assert.equal(budgetKindOf({ kind: 'expense', inBasket: false }), 'notPlanned');
  assert.equal(budgetKindOf({ kind: 'expense', inBasket: false, emergency: true }), 'emergency');
  assert.equal(budgetKindOf({ kind: 'expense', inBasket: true, emergency: true }), 'planned', 'only a not planned expense can be an emergency');
  assert.equal(budgetKindOf({ kind: 'income', inBasket: true }), 'expected');
  assert.equal(budgetKindOf({ kind: 'income', inBasket: false }), 'unexpected');
  assert.equal(budgetKindOf({ kind: 'transfer', inBasket: false }), null);
});

test('the Kind filter: Emergencies only narrows Not planned', () => {
  const ordinary = { kind: 'expense', inBasket: false };
  const emergency = { kind: 'expense', inBasket: false, emergency: true };
  const planned = { kind: 'expense', inBasket: true };
  assert.ok(passesKinds(ordinary, []));
  assert.ok(passesKinds(ordinary, ['notPlanned']) && passesKinds(emergency, ['notPlanned']));
  assert.ok(!passesKinds(ordinary, ['notPlanned', 'emergencies']) && passesKinds(emergency, ['notPlanned', 'emergencies']));
  assert.ok(passesKinds(planned, ['planned', 'emergencies']) && !passesKinds(ordinary, ['planned', 'emergencies']));
  assert.ok(passesKinds({ kind: 'income', inBasket: false }, ['unexpected']));
  assert.ok(!passesKinds({ kind: 'transfer', inBasket: false }, ['planned']));
});

test('unknown kinds in a saved list query are dropped', () => {
  assert.deepEqual(kindsOfQuery('planned,rainy,emergencies'), ['planned', 'emergencies']);
  assert.deepEqual(kindsOfQuery(null), []);
});

test('the emergency share of unplanned spending (Budget)', () => {
  const s = unplannedSplit([{ amount: -15000, emergency: true }, { amount: -26000 }]);
  assert.deepEqual([s.total, s.emergency], [41000, 15000]);
  assert.ok(Math.abs(s.share - 15000 / 41000) < 1e-9);
  assert.equal(unplannedSplit([]).share, 0);
});

test('the rainy day basket: the emergency average of whole months, to 500 (Analytics)', () => {
  assert.equal(emergencyAverage([15000, 12000, 18200]), 15000);
  assert.equal(emergencyAverage([0, 700]), 500);
  assert.equal(emergencyAverage([]), 0);
});

test('a Kind rule with Not planned and Emergencies only keeps only emergencies', async () => {
  const { narrowKinds } = await import('../src/entities/Money/model/ledgerFields');
  const q = narrowKinds({ filters: [{ id: 'r', kind: 'rule', field: 'kind', op: 'any_of', value: ['notPlanned', 'emergencies', 'planned'] }], advanced: null, sorts: [], search: '' });
  assert.deepEqual(q.filters[0].value, ['emergencies', 'planned']);
  const plain = narrowKinds({ filters: [{ id: 'r', kind: 'rule', field: 'kind', op: 'any_of', value: ['notPlanned'] }], advanced: null, sorts: [], search: '' });
  assert.deepEqual(plain.filters[0].value, ['notPlanned']);
});
