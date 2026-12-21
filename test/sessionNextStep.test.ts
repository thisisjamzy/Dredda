import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstName, nextStep, triesLeft } from '../src/entities/Session/model/nextStep';

const ready = { signedIn: true, emailVerified: true, hasAvatar: true, hasPin: true, unlocked: false, pinTries: 0 };

test('signed out visitors start at the welcome page', () => {
  assert.equal(nextStep({ ...ready, signedIn: false }), '/welcome');
});

test('email is confirmed before a PIN is made', () => {
  assert.equal(nextStep({ ...ready, emailVerified: false, hasPin: false }), '/confirm-email');
  assert.equal(nextStep({ ...ready, hasPin: false }), '/create-pin');
});

test('an avatar is picked after the email and before the PIN', () => {
  assert.equal(nextStep({ ...ready, hasAvatar: false, hasPin: false }), '/pick-avatar');
  assert.equal(nextStep({ ...ready, emailVerified: false, hasAvatar: false }), '/confirm-email');
  // An account that already has one skips the step.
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

test('first start (build brief D1): an unlocked new account goes to the walkthrough once', async () => {
  const { needsFirstStart, FIRST_START_FROM, tourIndex } = await import('../src/entities/Session/model/firstStart');
  assert.equal(nextStep({ ...ready, unlocked: true, firstStart: true }), '/start/tour/1');
  assert.equal(nextStep({ ...ready, unlocked: false, firstStart: true }), '/unlock');
  assert.equal(nextStep({ ...ready, hasAvatar: false, unlocked: true, firstStart: true }), '/pick-avatar');
  const fresh = new Date(FIRST_START_FROM.getTime() + 86400000);
  assert.equal(needsFirstStart(fresh, null), true);
  assert.equal(needsFirstStart(fresh, { tourSkippedAt: fresh }), false);
  assert.equal(needsFirstStart(fresh, { tourDoneAt: fresh }), false);
  assert.equal(needsFirstStart(new Date(2026, 0, 1), null), false, 'older accounts never see it');
  assert.equal(needsFirstStart(null, null), false);
  assert.equal(tourIndex('2'), 1);
  assert.equal(tourIndex('5'), null);
});
