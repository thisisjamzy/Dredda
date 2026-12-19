import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstName, nextStep, triesLeft } from '../src/entities/Session/model/nextStep';

const ready = { signedIn: true, emailVerified: true, hasPin: true, unlocked: false, pinTries: 0 };

test('signed out visitors start at the welcome page', () => {
  assert.equal(nextStep({ ...ready, signedIn: false }), '/welcome');
});

test('email is confirmed before a PIN is made', () => {
  assert.equal(nextStep({ ...ready, emailVerified: false, hasPin: false }), '/confirm-email');
  assert.equal(nextStep({ ...ready, hasPin: false }), '/create-pin');
});

test('a returning user enters the PIN, and five wrong tries ask for the password', () => {
  assert.equal(nextStep(ready), '/unlock');
  assert.equal(nextStep({ ...ready, pinTries: 4 }), '/unlock');
  assert.equal(nextStep({ ...ready, pinTries: 5 }), '/locked');
  assert.equal(triesLeft(1), 4);
});

test('an unlocked session goes straight in', () => {
  assert.equal(nextStep({ ...ready, unlocked: true }), null);
});

test('first name for the greeting', () => {
  assert.equal(firstName('Ama Mensah'), 'Ama');
  assert.equal(firstName(null), '');
});
