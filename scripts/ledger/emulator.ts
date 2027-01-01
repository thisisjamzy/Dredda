// Fills the Firebase emulator with a backup's old records, under a person
// who can sign in, so the whole move can be rehearsed in the app:
//
//   firebase emulators:start --only auth,firestore --project demo-dredda
//   npm run ledger:emulator -- Audit/private/backup.zip
//   NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-dredda NEXT_PUBLIC_FIREBASE_API_KEY=test npm run dev
//
// It only ever talks to the emulators on this computer, and refuses any
// project whose name does not start with "demo-".
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import { readTransferPackage } from '@/src/entities/Money/model/dredaTransfer';

const PROJECT = process.env.LEDGER_EMULATOR_PROJECT ?? 'demo-dredda';
const STORE = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
const EMAIL = 'rehearsal@dredda.test';
const PASSWORD = 'rehearsal-2027';
const PIN = '24680';

const local = (host: string) => /^(127\.0\.0\.1|localhost):\d+$/.test(host);
if (!PROJECT.startsWith('demo-') || !local(STORE) || !local(AUTH)) throw new Error('This only fills an emulator on this computer, with a demo- project.');

type Encoded = null | boolean | number | string | Encoded[] | { [key: string]: Encoded };
/** The backup's JSON, as Firestore's own. */
function wire(v: Encoded): unknown {
  if (v === null) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(wire) } };
  if (typeof v.$ts === 'string') {
    const ns = typeof v.$ns === 'number' ? v.$ns : null;
    return { timestampValue: ns === null ? v.$ts : `${v.$ts.slice(0, 19)}.${String(ns).padStart(9, '0')}Z` };
  }
  if (typeof v.$ref === 'string') return { referenceValue: `projects/${PROJECT}/databases/(default)/documents/${v.$ref}` };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wire(x)])) } };
}

const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
async function post(url: string, body: unknown, method = 'POST') {
  const res = await fetch(url, { method, headers: owner, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Error(`${url}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as Record<string, unknown>;
}

async function main() {
  const zip = process.argv[2];
  if (!zip) throw new Error('Give the backup: npm run ledger:emulator -- Audit/private/backup.zip');
  const read = await readTransferPackage(new Uint8Array(readFileSync(zip)));
  if (!read.ok) throw new Error(read.problem);

  await post(`http://${STORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, undefined, 'DELETE');
  await post(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, undefined, 'DELETE');
  const made = await post(`http://${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, { email: EMAIL, password: PASSWORD, displayName: 'Rehearsal', emailVerified: true });
  const uid = made.localId as string;

  const at = `projects/${PROJECT}/databases/(default)/documents`;
  const now = { timestampValue: new Date().toISOString() };
  const writes: { update: { name: string; fields: unknown } }[] = [
    { update: { name: `${at}/users/${uid}`, fields: { name: { stringValue: 'Rehearsal' }, email: { stringValue: EMAIL }, archived: { booleanValue: false }, createdAt: { timestampValue: '2026-01-01T00:00:00Z' } } } },
    { update: { name: `${at}/users/${uid}/private/pin`, fields: { pinHash: { stringValue: await bcrypt.hash(PIN, 10) }, updatedAt: now } } },
    { update: { name: `${at}/users/${uid}/settings/profile`, fields: { avatar: { stringValue: 'illustrated-1' } } } },
    { update: { name: `${at}/users/${uid}/settings/onboarding`, fields: { tourDoneAt: now, categoriesDoneAt: now, checkInSeenAt: now } } },
    ...read.pkg.rows.map((r) => ({ update: { name: `${at}/users/${uid}/${r.path}`, fields: (wire(r.encoded as Encoded) as { mapValue: { fields: unknown } }).mapValue.fields } })),
  ];
  for (let n = 0; n < writes.length; n += 300) await post(`http://${STORE}/v1/${at}:commit`, { writes: writes.slice(n, n + 300) });
  console.log(`${read.pkg.rows.length} old records are in the emulator. Sign in as ${EMAIL}, password ${PASSWORD}, PIN ${PIN}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
