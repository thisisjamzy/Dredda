import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLockMinutes, lockDue, lockWords } from '../src/entities/Session/model/lockAfter';

test('locked after time away: only once the chosen time has passed', () => {
  const away = 1_000_000;
  assert.equal(lockDue(null, away + 99 * 60_000, 5), false);
  assert.equal(lockDue(away, away + 4 * 60_000 + 59_000, 5), false);
  assert.equal(lockDue(away, away + 5 * 60_000, 5), true);
  assert.equal(lockDue(away, away + 61_000, 1), true);
});

test('locked after time away: only the offered times, worded plainly', () => {
  assert.equal(isLockMinutes(5), true);
  assert.equal(isLockMinutes(7), false);
  assert.equal(lockWords(1), '1 minute');
  assert.equal(lockWords(15), '15 minutes');
  assert.equal(lockWords(60), '1 hour');
});
