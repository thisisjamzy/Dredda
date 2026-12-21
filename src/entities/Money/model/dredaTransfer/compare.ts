// Comparing records as the import sees them: two documents are the same
// when their encoded forms match, key order aside, apart from the fields
// the import itself sets (createdBy, uid, dredaImport). Times compare to the
// microsecond, the precision Firestore keeps. Pure.

import type { Encoded } from './encode';

/** The fields the import sets on every record it writes; nothing else changes. */
export const IMPORT_FIELDS = ['createdBy', 'uid', 'dredaImport'] as const;
const SET_BY_IMPORT = new Set<string>(IMPORT_FIELDS);

const isTime = (v: { [k: string]: Encoded }) => typeof v.$ts === 'string' && Object.keys(v).every((k) => k === '$ts' || k === '$ns');

function norm(v: Encoded): Encoded {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(norm);
  if (isTime(v)) {
    const ns = typeof v.$ns === 'number' ? Math.floor(v.$ns / 1000) * 1000 : null;
    return ns === null || ns % 1e6 === 0 ? { $ts: v.$ts } : { $ts: v.$ts, $ns: ns };
  }
  const out: { [k: string]: Encoded } = {};
  for (const k of Object.keys(v).sort()) out[k] = norm(v[k]);
  return out;
}

/** The record as one string: sorted keys, times to the microsecond, the import's own fields left out. */
export function canonical(record: { [k: string]: Encoded }, keepOnly?: string[]): string {
  const top: { [k: string]: Encoded } = {};
  for (const [k, v] of Object.entries(record)) if (!SET_BY_IMPORT.has(k) && (!keepOnly || keepOnly.includes(k))) top[k] = v;
  return JSON.stringify(norm(top));
}

export const sameRecord = (a: { [k: string]: Encoded }, b: { [k: string]: Encoded }, keepOnly?: string[]) => canonical(a, keepOnly) === canonical(b, keepOnly);

/** Money figures equal to the cent. */
export const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.005;
