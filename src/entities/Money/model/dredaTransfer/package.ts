// Reading a dreda-transfer zip and checking it is the file Dreda made:
// format and version, then every file's SHA-256 and row count against the
// manifest, then every Record decoded. Pure apart from the SHA-256 and
// inflate it is given (Web Crypto and DecompressionStream in the browser,
// the same in Node).

import { parseTransferCsv, TRANSFER_COLUMNS } from './csv';
import { decodeRecord, decodeValue, type DecodeMakers, type Encoded } from './encode';
import { CHANGED_FILE, placeOf, TRANSFER_FORMAT, TRANSFER_VERSION, type TransferPlace } from './format';
import type { TransferControls, TransferDoc, TransferWarning } from './controls';
import { readZip, ZipReadError, type Inflate } from './zipRead';

export interface TransferFileEntry {
  path: string;
  collection: string;
  count: number;
  sha256: string;
}

export interface TransferManifest {
  format: string;
  version: number;
  exportId: string;
  exportedAt: string;
  appVersion: string;
  timeZone: string;
  currency: { default: string | null; display: string | null };
  files: TransferFileEntry[];
  controls: TransferControls;
  warnings: TransferWarning[];
}

/** One row of a file: where the document lives and its Record cell, as written. */
export interface PackageRow extends TransferPlace {
  /** The Record cell exactly as in the file. */
  cell: string;
  /** The Record cell parsed, Timestamps and references still in their JSON form. */
  encoded: { [key: string]: Encoded };
  /** The file and line, for messages ("transactions.csv, line 3"). */
  file: string;
  line: number;
}

export interface TransferPackage {
  manifest: TransferManifest;
  /** Every row of every file, in file order. */
  rows: PackageRow[];
  /** How many entries the zip holds (the CSVs and the manifest). */
  entries: number;
}

export type Sha256 = (bytes: Uint8Array) => Promise<string>;

/** Lowercase hex SHA-256 with Web Crypto. */
export const sha256Hex: Sha256 = async (bytes) => {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

export type PackageRead = { ok: true; pkg: TransferPackage } | { ok: false; problem: string };

const NOT_DREDA = 'This is not a file from Dreda. In Dreda, open Settings, Data, choose Download under Move to Dredda, and use the zip it makes.';

export async function readTransferPackage(bytes: Uint8Array, io: { sha256?: Sha256; inflate?: Inflate } = {}): Promise<PackageRead> {
  const sha256 = io.sha256 ?? sha256Hex;
  let entries;
  try {
    entries = await readZip(bytes, io.inflate);
  } catch (e) {
    return { ok: false, problem: e instanceof ZipReadError ? `${e.message} ${NOT_DREDA}` : NOT_DREDA };
  }
  const byName = new Map(entries.map((e) => [e.name, e.bytes]));
  const manifestBytes = byName.get('manifest.json');
  if (!manifestBytes) return { ok: false, problem: NOT_DREDA };
  let manifest: TransferManifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
  } catch {
    return { ok: false, problem: CHANGED_FILE };
  }
  if (manifest.format !== TRANSFER_FORMAT) return { ok: false, problem: NOT_DREDA };
  if (manifest.version !== TRANSFER_VERSION) return { ok: false, problem: `This file is version ${manifest.version} of Dreda's export, and Dredda reads version ${TRANSFER_VERSION}. Update Dredda, or export again from Dreda.` };
  if (!Array.isArray(manifest.files) || !manifest.controls || !Array.isArray(manifest.warnings)) return { ok: false, problem: CHANGED_FILE };

  // Every entry is listed, and every listed file is there and unchanged.
  const listed = new Set(manifest.files.map((f) => f.path));
  if (entries.some((e) => e.name !== 'manifest.json' && !listed.has(e.name))) return { ok: false, problem: CHANGED_FILE };
  const rows: PackageRow[] = [];
  const dec = new TextDecoder('utf-8', { fatal: true });
  for (const f of manifest.files) {
    const fileBytes = byName.get(f.path);
    if (!fileBytes || (await sha256(fileBytes)) !== f.sha256) return { ok: false, problem: CHANGED_FILE };
    let table: string[][];
    try {
      table = parseTransferCsv(dec.decode(fileBytes));
    } catch {
      return { ok: false, problem: CHANGED_FILE };
    }
    const [header, ...data] = table;
    if (!header || header.join(',') !== TRANSFER_COLUMNS.join(',') || data.length !== f.count) return { ok: false, problem: CHANGED_FILE };
    for (const [i, r] of data.entries()) {
      const [path, id, parentId, , , , , , cell] = r;
      let place: TransferPlace;
      let encoded: { [key: string]: Encoded };
      try {
        place = placeOf(path);
        encoded = JSON.parse(cell);
      } catch {
        return { ok: false, problem: CHANGED_FILE };
      }
      if (place.collection !== f.collection || place.id !== id || (place.parentId ?? '') !== parentId || !encoded || typeof encoded !== 'object' || Array.isArray(encoded)) return { ok: false, problem: CHANGED_FILE };
      rows.push({ ...place, cell, encoded, file: f.path, line: i + 2 });
    }
  }
  return { ok: true, pkg: { manifest, rows, entries: entries.length } };
}

/** Every row decoded into a document, Timestamps and references made by `makers`. */
export function decodeRows<T, R>(rows: PackageRow[], makers: DecodeMakers<T, R>): TransferDoc[] {
  return rows.map((r) => ({ path: r.path, collection: r.collection, id: r.id, parentId: r.parentId, data: decodeRecord(r.cell, makers) }));
}

/** controls.stats back to documents, for comparing with what Dredda rebuilds. */
export function decodeStats<T, R>(manifest: TransferManifest, makers: DecodeMakers<T, R>): Record<'stats' | 'statsMonthly' | 'statsBudgetProgress', Record<string, Record<string, unknown>>> {
  const one = (m: Record<string, Encoded> | undefined) => Object.fromEntries(Object.entries(m ?? {}).map(([id, v]) => [id, decodeValue(v, makers) as Record<string, unknown>]));
  const s = manifest.controls.stats;
  return { stats: one(s?.stats), statsMonthly: one(s?.statsMonthly), statsBudgetProgress: one(s?.statsBudgetProgress) };
}

/** Rows per collection. */
export const countsOf = (rows: { collection: string }[]) => rows.reduce<Record<string, number>>((m, r) => ((m[r.collection] = (m[r.collection] ?? 0) + 1), m), {});
