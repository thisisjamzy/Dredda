import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseServiceAccount } from '@/src/shared/server/firebaseAdmin';

const key = '-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----\n';
const account = { project_id: 'dredda-2bcb5', client_email: 'a@dredda-2bcb5.iam.gserviceaccount.com', private_key: key };

test('a service account pasted as one line of JSON is read as it is', () => {
  assert.equal(parseServiceAccount(JSON.stringify(account))?.private_key, key);
});

test('a key whose line breaks were pasted as backslash n gets its line breaks back', () => {
  const pasted = JSON.stringify(account).replace(/\\n/g, '\\\\n');
  assert.notEqual(JSON.parse(pasted).private_key, key);
  assert.equal(parseServiceAccount(pasted)?.private_key, key);
  assert.equal(parseServiceAccount(`  ${pasted}\n`)?.private_key, key);
});

test("another project's account, or one that is not JSON, is never used", () => {
  assert.equal(parseServiceAccount(JSON.stringify({ ...account, project_id: 'kraig-a677b' })), null);
  assert.equal(parseServiceAccount('not json'), null);
  assert.equal(parseServiceAccount(undefined), null);
});
