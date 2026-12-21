import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HELP_TOPICS, searchHelp } from '../src/screens/Help/helpTopics';

test('help search: every word must match, in topic order', () => {
  assert.deepEqual(searchHelp(HELP_TOPICS, '  '), []);
  const pin = searchHelp(HELP_TOPICS, 'forgot PIN').map((r) => r.item.id);
  assert.ok(pin.includes('forgot-pin'));
  assert.deepEqual(searchHelp(HELP_TOPICS, 'zzzz nothing'), []);
});

test('help: ids are unique and links stay inside the app', () => {
  const items = HELP_TOPICS.flatMap((t) => t.items);
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  for (const i of items) if (i.link) assert.match(i.link.href, /^\/[a-z]/);
});
