import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shuffledKeys } from '../src/shared/lib/pinKeys';

test('the PIN pad shuffles its digits and keeps the blank and delete keys in place', () => {
  const seen = new Set<string>();
  for (let n = 0; n < 50; n++) {
    const k = shuffledKeys();
    assert.equal(k.length, 12);
    assert.equal(k[9], '');
    assert.equal(k[11], 'back');
    assert.deepEqual([...k.filter((x) => x !== '' && x !== 'back')].sort(), ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
    seen.add(k.join(''));
  }
  assert.ok(seen.size > 40);
});
