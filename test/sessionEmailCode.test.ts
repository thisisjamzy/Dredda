import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCode, CODE_LIFE_MS, digitsOf, isCode, isDead, makeCode, newCodeDoc, resendWait } from '../src/entities/Session/model/emailCode';

const now = 1_000_000;

test('a code is five digits, leading zeros kept', () => {
  assert.equal(makeCode(0.48217), '48217');
  assert.equal(makeCode(0.00042), '00042');
  assert.equal(makeCode(0.999999), '99999');
  assert.ok(isCode('04821'));
  assert.ok(!isCode('4821'));
  assert.equal(digitsOf(' 48 217 '), '48217');
});

test('the code works for ten minutes', () => {
  const doc = newCodeDoc('h', now);
  assert.equal(checkCode(doc, 'h', now + CODE_LIFE_MS - 1).result, 'right');
  assert.equal(checkCode(doc, 'h', now + CODE_LIFE_MS).result, 'dead');
});

test('three wrong tries kill it', () => {
  let doc = newCodeDoc('h', now);
  const one = checkCode(doc, 'x', now);
  assert.equal(one.result, 'wrong');
  doc = (one as { doc: typeof doc }).doc;
  const two = checkCode(doc, 'x', now);
  assert.equal(two.result, 'wrong');
  doc = (two as { doc: typeof doc }).doc;
  assert.equal(doc.tries, 2);
  assert.equal(checkCode(doc, 'x', now).result, 'dead');
  assert.ok(isDead({ ...doc, tries: 3 }, now));
  // Even the right code is refused once it is dead.
  assert.equal(checkCode({ ...doc, tries: 3 }, 'h', now).result, 'dead');
});

test('a new code waits 45 seconds after the last', () => {
  const doc = newCodeDoc('h', now);
  assert.equal(resendWait(null, now), 0);
  assert.equal(resendWait(doc, now), 45);
  assert.equal(resendWait(doc, now + 44_500), 1);
  assert.equal(resendWait(doc, now + 45_000), 0);
});
