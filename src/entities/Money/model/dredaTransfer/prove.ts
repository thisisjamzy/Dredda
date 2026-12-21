// Proving nothing was lost: what Dredda holds after the import, read back,
// against the manifest. Counts per collection, each wallet's stored balance
// and its balance from the ledger, each debt, each month's totals in the
// time zone, each basket's items, Dreda's stored stats against the rebuilt
// ones, and one record of each collection read back exactly. The import is
// only done when every line agrees, or when the person has read the
// differences and chosen to keep them.
//
// Pure: records are encoded documents, as read back and encoded.

import { computeAudit } from '@/src/core/shared/firestore/reconciliation';
import type { FirestoreAccount } from '@/src/core/shared/firestore/types';
import { sameRecord } from './compare';
import { transferControls, type TransferDoc } from './controls';
import { decodeValue, type Encoded } from './encode';
import { COLLECTION_LABEL, NOT_WRITTEN } from './format';
import { decodeStats, type PackageRow, type TransferManifest } from './package';
import { compareStats, rebuildStatsFrom, type EncodedDoc } from './stats';

export type ProofGroup = 'count' | 'wallet' | 'ledger' | 'debt' | 'month' | 'basket' | 'stats' | 'record';

export interface ProofLine {
  group: ProofGroup;
  label: string;
  expected: string;
  got: string;
  ok: boolean;
}

export interface Proof {
  lines: ProofLine[];
  /** Every line agrees. */
  ok: boolean;
  differences: ProofLine[];
}

export interface HeldAfter extends EncodedDoc {
  parentId: string | null;
}

/** A Timestamp-like value for the controls (they only call toDate). */
const plainTime = (seconds: number, nanoseconds: number) => ({ seconds, nanoseconds, toDate: () => new Date(seconds * 1000 + Math.floor(nanoseconds / 1e6)) });
const keepRef = (path: string) => ({ $ref: path });

const fmt = (n: number) => String(Math.round(n * 100) / 100);
const summary = (o: Record<string, unknown> | undefined) => (o ? Object.entries(o).map(([k, v]) => `${k} ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ') : 'nothing');

export function proveImport(args: { manifest: TransferManifest; rows: PackageRow[]; after: HeldAfter[]; now: Date }): Proof {
  const { manifest: m, rows, now } = args;
  const lines: ProofLine[] = [];
  const add = (group: ProofGroup, label: string, expected: string, got: string) => lines.push({ group, label, expected, got, ok: expected === got });
  const inFile = new Set(rows.map((r) => r.path));
  const after = args.after.filter((d) => inFile.has(d.path));
  const afterByPath = new Map(after.map((d) => [d.path, d]));

  // Counts per collection.
  for (const f of m.files) {
    const label = COLLECTION_LABEL[f.collection] ?? f.collection;
    if (NOT_WRITTEN.has(f.collection)) {
      add('count', `${label}, kept in the import record (Dredda does not use them)`, String(f.count), String(rows.filter((r) => r.collection === f.collection).length));
      continue;
    }
    add('count', label, String(f.count), String(after.filter((d) => d.collection === f.collection).length));
  }

  // The manifest's controls, worked out again from what Dredda holds.
  const docs = new Map<string, TransferDoc[]>();
  for (const d of after) docs.set(d.collection, [...(docs.get(d.collection) ?? []), { path: d.path, collection: d.collection, id: d.id, parentId: d.parentId, data: decodeValue(d.encoded as Encoded, { timestamp: plainTime, reference: keepRef }) as Record<string, unknown> }]);
  const c = transferControls(docs, { stats: [], statsMonthly: [], statsBudgetProgress: [] }, m.timeZone);
  const want = m.controls;
  const compareMap = (group: ProofGroup, prefix: string, expected: Record<string, object>, got: Record<string, object>) => {
    for (const id of [...new Set([...Object.keys(expected), ...Object.keys(got)])].sort()) add(group, `${prefix} ${id}`, summary(expected[id] as Record<string, unknown>), summary(got[id] as Record<string, unknown>));
  };
  compareMap('wallet', 'Wallet', want.wallets, c.wallets);
  compareMap('debt', 'Debt', want.debts, c.debts);
  compareMap('month', 'Month', want.months, c.months);
  compareMap('basket', 'Basket', want.baskets, c.baskets);

  // Each wallet's balance from the ledger: equal to the stored one, or off by exactly what Dreda warned.
  const warned = new Map<string, number>();
  for (const w of m.warnings) {
    if (w.kind !== 'balance_mismatch') continue;
    const n = /difference (-?[\d.]+)/.exec(w.detail);
    if (n) warned.set(w.path.replace(/^accounts\//, ''), Number(n[1]));
  }
  const reconciled = new Set<string>();
  for (const r of after.filter((d) => d.collection === 'reconciliations')) Object.keys((r.encoded.reportedBalances as Record<string, unknown> | undefined) ?? {}).forEach((id) => reconciled.add(id));
  const plain = (col: string) => after.filter((d) => d.collection === col).map((d) => ({ ...(d.encoded as Record<string, unknown>), id: d.id }));
  const audit = computeAudit(plain('accounts') as unknown as FirestoreAccount[], plain('transactions') as never, plain('transfers') as never, reconciled);
  for (const a of audit.accounts) add('ledger', `Wallet ${a.accountId} from its entries`, `difference ${fmt(warned.get(a.accountId) ?? 0)}`, `difference ${fmt(a.difference)}`);

  // Stats: rebuilt from the ledger, against Dreda's stored copies.
  const stored = decodeStats(m, { timestamp: (s, n) => ({ $ts: new Date(s * 1000 + Math.floor(n / 1e6)).toISOString() }), reference: keepRef });
  const rules = rows.filter((r) => r.collection === 'budgetRules').map((r) => ({ path: r.path, collection: r.collection, id: r.id, encoded: r.encoded }));
  const rebuilt = rebuildStatsFrom(after, m.timeZone, now, rules, Object.keys(stored.statsBudgetProgress));
  for (const s of compareStats(rebuilt, stored)) lines.push({ group: 'stats', label: s.label, expected: fmt(s.expected), got: fmt(s.got), ok: s.ok });

  // One record of each collection, read back exactly.
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.collection) || NOT_WRITTEN.has(r.collection)) continue;
    seen.add(r.collection);
    const back = afterByPath.get(r.path);
    const keepOnly = r.collection === 'settings' ? Object.keys(r.encoded) : undefined;
    const ok = Boolean(back) && sameRecord(r.encoded, back!.encoded, keepOnly);
    lines.push({ group: 'record', label: `${r.path} read back`, expected: 'as in the file', got: back ? (ok ? 'as in the file' : 'different') : 'missing', ok });
  }

  const differences = lines.filter((l) => !l.ok);
  return { lines, ok: differences.length === 0, differences };
}

/** The proof as a CSV, for the Done step's download. */
export function proofCsv(p: Proof, header: { exportId: string; batchId: string; at: Date }): string {
  const cell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = [
    ['Export', header.exportId, '', '', ''],
    ['Import', header.batchId, '', '', ''],
    ['Date', header.at.toISOString(), '', '', ''],
    ['Group', 'What', 'In the file', 'In Dredda', 'Agrees'],
    ...p.lines.map((l) => [l.group, l.label, l.expected, l.got, l.ok ? 'Yes' : 'No']),
  ];
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
