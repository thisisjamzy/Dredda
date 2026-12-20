// Archived baskets: the line under each name, as drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archivedLine, byArchived, repeatsOf } from '../src/entities/Money/model/archivedBaskets';

test('each basket says how often and when it was archived', () => {
  assert.equal(archivedLine({ id: 'w', name: 'Wedding gift', repeats: 'once', archivedOn: new Date(2026, 10, 2) }), 'One time, archived on 2 Nov 2026');
  assert.equal(archivedLine({ id: 'r', name: 'Old rent', repeats: 'monthly', archivedOn: null }), 'Every month, archived');
  assert.deepEqual([repeatsOf('monthly', null), repeatsOf(null, 'Fixed'), repeatsOf('once', 'Fixed'), repeatsOf(null, null)], ['monthly', 'monthly', 'once', 'once']);
});

test('newest archived first', () => {
  const list = [
    { id: 'a', name: 'A', repeats: 'once' as const, archivedOn: new Date(2026, 6, 1) },
    { id: 'b', name: 'B', repeats: 'once' as const, archivedOn: new Date(2026, 10, 2) },
  ].sort(byArchived);
  assert.deepEqual(list.map((b) => b.id), ['b', 'a']);
});
