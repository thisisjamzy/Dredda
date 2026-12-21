// Request a feature (build brief D3): what is written and how it reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyRequest, newestFirst, requestInput, requestProblems, sentLabel } from '../src/entities/FeatureRequest/model/featureRequest';

test('a name and the wish are needed; the rest is optional', () => {
  assert.deepEqual(requestProblems(emptyRequest()), { title: 'Give it a short name.', wish: 'Say how you wish it would work.' });
  assert.deepEqual(requestProblems({ ...emptyRequest(), title: 'Split a bill', wish: 'Pick who was there' }), { title: null, wish: null });
});

test('it is written trimmed, as received, with a known area or none', () => {
  const doc = requestInput({ title: '  Split a bill with friends ', wish: ' Pick who was there ', today: '', area: 'Debts', mayContact: true });
  assert.deepEqual(doc, { title: 'Split a bill with friends', wish: 'Pick who was there', today: '', area: 'Debts', mayContact: true, status: 'received' });
  assert.equal(requestInput({ ...emptyRequest(), area: 'Elsewhere' }).area, null);
});

test('when it was sent, newest first', () => {
  const now = new Date(2026, 11, 15, 10);
  assert.equal(sentLabel(new Date(2026, 11, 15, 8), now), 'Sent today');
  assert.equal(sentLabel(new Date(2026, 11, 2), now), 'Sent 2 Dec');
  assert.equal(sentLabel(new Date(2025, 10, 14), now), 'Sent 14 Nov 2025');
  const rows = newestFirst([{ createdAt: new Date(2026, 10, 1) }, { createdAt: new Date(2026, 11, 1) }] as never);
  assert.equal((rows[0] as { createdAt: Date }).createdAt.getMonth(), 11);
});
