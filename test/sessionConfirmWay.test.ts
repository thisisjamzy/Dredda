import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { User } from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { EMAIL_CODES_ON } from '@/src/entities/Session/model/emailCode';
import { requestEmailCode } from '@/src/entities/Session/model/afterSignIn';
import { authErrorMessage } from '@/src/entities/Session/api/firebaseErrors';

test('the email code is off: confirming is always the link, and no server is asked', async () => {
  assert.equal(EMAIL_CODES_ON, false);
  const asked: string[] = [];
  const before = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    asked.push(url);
    return new Response(null, { status: 500 });
  }) as typeof fetch;
  try {
    assert.deepEqual(await requestEmailCode({ getIdToken: async () => 't' } as unknown as User), { way: 'link' });
    assert.deepEqual(asked, []);
  } finally {
    globalThis.fetch = before;
  }
});

test("sign in shows Dredda's own messages, and plain words for Firebase's codes", () => {
  assert.equal(authErrorMessage(new Error('The code did not go. Try again in a moment.')), 'The code did not go. Try again in a moment.');
  assert.equal(authErrorMessage(new TypeError('x is undefined')), 'Something went wrong. Try again.');
  assert.equal(authErrorMessage(new FirebaseError('auth/invalid-credential', 'm')), 'That email and password do not match.');
  assert.match(authErrorMessage(new FirebaseError('unavailable', 'm')), /could not reach the internet/);
  assert.match(authErrorMessage(new FirebaseError('permission-denied', 'm')), /could not open your records/);
});
