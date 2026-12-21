// Writing a dreda-transfer v1 package: Dreda's builder
// (app/src/shared/exchange/transfer/build.ts), ported as it is, so Dredda's
// Full backup is the same format and comes back through "Your Dreda data".
// A Dredda backup also holds the Dredda section's collections (investments,
// exchanges, rateHistory; reference/dreda/DREDA-TRANSFER-FORMAT.md).
//
// Pure: no Firebase. SHA-256 comes from Web Crypto.

import { modeOfKind, REF_PREFIXES, type RefKind } from '@/src/core/shared/refs/format';
import { zip } from '../exportData';
import { toTransferCsv } from './csv';
import { encodeRecord } from './encode';
import { dateOf, dayIn, transferControls, transferWarnings, type Docs, type TransferDoc } from './controls';
import { byCodepoint, fileOfCollection, placeOf, STATS_COLLECTIONS, TRANSFER_COLLECTIONS, TRANSFER_FORMAT, TRANSFER_VERSION } from './format';
import { sha256Hex, type TransferFileEntry, type TransferManifest } from './package';

export interface TransferInput {
  /** Every document read: path under users/{uid}, and its data as Firestore gave it. */
  docs: { path: string; data: Record<string, unknown> }[];
  exportId: string;
  exportedAt: Date;
  appVersion: string;
  /** Used only when settings/app has no time zone. */
  fallbackTimeZone?: string;
  /** Write the Dredda section's collections too (Dredda's Full backup). */
  dredda?: boolean;
}

export interface BuiltPackage {
  fileName: string;
  manifest: TransferManifest;
  /** manifest.json first, then the CSVs in file order. */
  files: { name: string; bytes: Uint8Array }[];
  zip: Uint8Array;
}

const MONEY_REF_KINDS = new Set((Object.keys(REF_PREFIXES) as RefKind[]).filter((k) => modeOfKind(k) === 'money'));

const firstOf = <T,>(data: Record<string, unknown>, keys: string[], pick: (v: unknown) => T | null): T | null => {
  for (const k of keys) {
    const v = pick(data[k]);
    if (v !== null) return v;
  }
  return null;
};
const asText = (v: unknown) => (typeof v === 'string' && v ? v : null);
const asNumber = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export async function buildTransfer(input: TransferInput): Promise<BuiltPackage> {
  const collections = TRANSFER_COLLECTIONS.filter((c) => input.dredda || !c.dredda);
  const docs: Docs = new Map();
  const stats = { stats: [] as TransferDoc[], statsMonthly: [] as TransferDoc[], statsBudgetProgress: [] as TransferDoc[] };
  const specs = new Map(collections.map((c) => [c.collection, c]));
  const seen = new Set<string>();
  for (const raw of input.docs) {
    if (seen.has(raw.path)) throw new Error(`"${raw.path}" was read twice`);
    seen.add(raw.path);
    const doc: TransferDoc = { ...placeOf(raw.path), data: raw.data };
    if ((STATS_COLLECTIONS as readonly string[]).includes(doc.collection)) {
      stats[doc.collection as keyof typeof stats].push(doc);
      continue;
    }
    const spec = specs.get(doc.collection);
    if (!spec) throw new Error(`"${doc.collection}" is not a collection a transfer knows (${raw.path})`);
    if (spec.docIds && !spec.docIds.includes(doc.id)) continue;
    if (spec.collection === 'refs' && !MONEY_REF_KINDS.has(doc.data.kind as RefKind)) continue;
    const list = docs.get(doc.collection) ?? [];
    list.push(doc);
    docs.set(doc.collection, list);
  }
  for (const list of [...docs.values(), ...Object.values(stats)]) list.sort((a, b) => byCodepoint(a.path, b.path));

  const app = docs.get('settings')?.find((d) => d.id === 'app')?.data ?? {};
  const timeZone = asText(app.timezone) ?? input.fallbackTimeZone ?? 'UTC';
  const currency = { default: asText(app.defaultCurrency), display: asText(app.displayCurrency) };

  const walletNames = new Map((docs.get('accounts') ?? []).map((a) => [a.id, asText(a.data.name) ?? a.id]));
  const walletCell = (d: Record<string, unknown>) => {
    const one = asText(d.accountId);
    if (one) return walletNames.get(one) ?? one;
    const from = asText(d.fromAccountId);
    const to = asText(d.toAccountId);
    if (from || to) return `${from ? (walletNames.get(from) ?? from) : ''} to ${to ? (walletNames.get(to) ?? to) : ''}`;
    return '';
  };
  const row = (d: TransferDoc): string[] => {
    const at = firstOf(d.data, ['date', 'occurredAt', 'startDate', 'performedAt', 'expectedDate', 'at', 'createdAt'], dateOf);
    const amount = firstOf(d.data, ['amount', 'principalAmount', 'currentBalance', 'expectedAmount'], asNumber);
    return [
      d.path,
      d.id,
      d.parentId ?? '',
      asText(d.data.ref) ?? '',
      firstOf(d.data, ['name', 'description', 'title', 'lender', 'householdName'], asText) ?? '',
      at ? dayIn(at, timeZone) : '',
      amount === null ? '' : String(amount),
      walletCell(d.data),
      encodeRecord(d.data),
    ];
  };

  const enc = new TextEncoder();
  const csvFiles: { name: string; bytes: Uint8Array }[] = [];
  const entries: TransferFileEntry[] = [];
  for (const spec of collections) {
    const list = docs.get(spec.collection) ?? [];
    if (spec.onlyIfAny && !list.length) continue;
    const bytes = enc.encode(toTransferCsv(list.map(row)));
    const name = fileOfCollection(spec.collection);
    csvFiles.push({ name, bytes });
    entries.push({ path: name, collection: spec.collection, count: list.length, sha256: await sha256Hex(bytes) });
  }

  const manifest: TransferManifest = {
    format: TRANSFER_FORMAT,
    version: TRANSFER_VERSION,
    exportId: input.exportId,
    exportedAt: input.exportedAt.toISOString(),
    appVersion: input.appVersion,
    timeZone,
    currency,
    files: entries,
    controls: transferControls(docs, stats, timeZone),
    warnings: transferWarnings(docs),
  };
  const files = [{ name: 'manifest.json', bytes: enc.encode(JSON.stringify(manifest, null, 2) + '\n') }, ...csvFiles];
  return { fileName: `${input.dredda ? 'dredda-backup' : 'dreda-transfer'}-${dayIn(input.exportedAt, timeZone)}.zip`, manifest, files, zip: zip(files, input.exportedAt) };
}
