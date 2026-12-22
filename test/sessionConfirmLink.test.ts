import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FirebaseError } from 'firebase/app';
import { isAuthorisedHost } from '@/src/entities/Session/api/returnLink';
import { sendErrorMessage } from '@/src/entities/Session/api/firebaseErrors';

test('the email leads back only to a domain Firebase lists', () => {
  const domains = ['localhost', 'dredda-2bcb5.web.app'];
  assert.equal(isAuthorisedHost('localhost', domains), true);
  assert.equal(isAuthorisedHost('beta.dredda-2bcb5.web.app', domains), true);
  assert.equal(isAuthorisedHost('dredda.vercel.app', domains), false);
  assert.equal(isAuthorisedHost('notlocalhost', domains), false);
});

test('a limit on sending is not called too many tries', () => {
  assert.doesNotMatch(sendErrorMessage(new FirebaseError('auth/too-many-requests', 'm')), /tries/);
  assert.match(sendErrorMessage(new FirebaseError('auth/network-request-failed', 'm')), /could not reach the internet/);
});
