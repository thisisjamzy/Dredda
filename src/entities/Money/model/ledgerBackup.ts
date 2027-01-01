// A full backup of a ledger (dredda-ledger v1): every record it holds, as
// it is, and the person's own settings, saved lists, check-ins and feature
// requests. One zip with a list of its files and each one's fingerprint, so
// a damaged or edited file is never brought back. The PIN is never in it.
// Pure: Timestamps come from the makers it is given.

import type { Filling } from '@/src/core/ledger/store';
import type { Ledger } from '@/src/core/ledger';
import { zip } from './exportData';
import { decodeValue, encodeValue, type DecodeMakers, type Encoded } from './dredaTransfer/encode';
import { sha256Hex } from './dredaTransfer/package';
import { readZip } from './dredaTransfer/zipRead';

export const LEDGER_FORMAT = 'dredda-ledger';
const LISTS = ['wallets', 'entries', 'baskets', 'items', 'changes', 'categories', 'checks', 'months', 'rates', 'history'] as const;
type List = (typeof LISTS)[number];

/** What belongs to the person, not the ledger. Each record by its ID. */
export interface PersonRecords {
  settings: Record<string, Record<string, unknown>>;
  checkins: Record<string, Record<string, unknown>>;
  featureRequests: Record<string, Record<string, unknown>>;
}
const PERSON = ['settings', 'checkins', 'featureRequests'] as const;

export interface LedgerManifest {
  format: typeof LEDGER_FORMAT;
  version: 1;
  exportId: string;
  exportedAt: string;
  appVersion: string;
  ledger: { name: string; homeCurrency: string; timeZone: string };
  files: { path: string; count: number; sha256: string }[];
}

export interface LedgerBackup {
  manifest: LedgerManifest;
  ledger: Filling;
  person: PersonRecords;
}

const json = (x: unknown) => new TextEncoder().encode(JSON.stringify(encodeValue(x)));

export async function makeLedgerBackup(held: Filling, person: PersonRecords, info: { exportId: string; exportedAt: Date; appVersion: string }): Promise<{ name: string; bytes: Uint8Array; manifest: LedgerManifest }> {
  const files: { path: string; count: number; bytes: Uint8Array }[] = [
    { path: 'ledger/ledger.json', count: 1, bytes: json(held.ledger) },
    ...LISTS.map((k) => ({ path: `ledger/${k}.json`, count: held[k].length, bytes: json(held[k]) })),
    ...PERSON.map((k) => ({ path: `person/${k}.json`, count: Object.keys(person[k]).length, bytes: json(person[k]) })),
  ];
  const manifest: LedgerManifest = {
    format: LEDGER_FORMAT,
    version: 1,
    exportId: info.exportId,
    exportedAt: info.exportedAt.toISOString(),
    appVersion: info.appVersion,
    ledger: { name: held.ledger.name, homeCurrency: held.ledger.homeCurrency, timeZone: held.ledger.timeZone },
    files: await Promise.all(files.map(async (f) => ({ path: f.path, count: f.count, sha256: await sha256Hex(f.bytes) }))),
  };
  const bytes = zip([{ name: 'manifest.json', bytes: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) }, ...files.map((f) => ({ name: f.path, bytes: f.bytes }))], info.exportedAt);
  return { name: `dredda-backup-${info.exportedAt.toISOString().slice(0, 10)}.zip`, bytes, manifest };
}

export type BackupRead = { ok: true; backup: LedgerBackup } | { ok: false; problem: string };

/** null: not one of these, so it may be an older backup. */
export async function readLedgerBackup(bytes: Uint8Array, makers: DecodeMakers<unknown, unknown>): Promise<BackupRead | null> {
  let files: Map<string, Uint8Array>;
  try {
    files = new Map((await readZip(bytes)).map((f) => [f.name, f.bytes]));
  } catch {
    return null;
  }
  const first = files.get('manifest.json');
  if (!first) return null;
  let manifest: LedgerManifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(first)) as LedgerManifest;
  } catch {
    return null;
  }
  if (manifest.format !== LEDGER_FORMAT) return null;
  if (manifest.version !== 1) return { ok: false, problem: 'This backup was made by a newer Dredda. Update Dredda first, then bring it in.' };
  const parts: Record<string, unknown> = {};
  for (const path of ['ledger/ledger.json', ...LISTS.map((k) => `ledger/${k}.json`), ...PERSON.map((k) => `person/${k}.json`)]) {
    const said = manifest.files.find((f) => f.path === path);
    const body = files.get(path);
    if (!said || !body || (await sha256Hex(body)) !== said.sha256) return { ok: false, problem: 'This backup was changed or damaged after it was made, so it was not read. Use the file exactly as Dredda made it.' };
    parts[path] = decodeValue(JSON.parse(new TextDecoder().decode(body)) as Encoded, makers);
  }
  return {
    ok: true,
    backup: {
      manifest,
      ledger: { ledger: parts['ledger/ledger.json'] as Ledger, ...(Object.fromEntries(LISTS.map((k) => [k, parts[`ledger/${k}.json`]])) as Pick<Filling, List>) },
      person: Object.fromEntries(PERSON.map((k) => [k, parts[`person/${k}.json`]])) as unknown as PersonRecords,
    },
  };
}
