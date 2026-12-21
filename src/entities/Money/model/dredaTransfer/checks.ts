// The Check step: what is in the file, what Dreda warned about, and what
// stops the import. Nothing is dropped: a record the rules would refuse, a
// link to nothing, a record already in Dredda with other content, a time
// zone or currency that differs on an account in use, and a data fix whose
// ID means something else in Dredda each stop it, listed one by one.
//
// Pure.

import { transferWarnings, type TransferDoc, type TransferWarning } from './controls';
import type { Encoded } from './encode';
import { sameRecord } from './compare';
import { COLLECTION_LABEL, comparedFields, MANAGED, MONEY_RECORDS, NOT_WRITTEN, REPLACED } from './format';
import { countsOf, type PackageRow, type TransferPackage } from './package';

/** A document Dredda already holds, encoded the same way as a Record. */
export interface HeldDoc {
  path: string;
  collection: string;
  id: string;
  parentId: string | null;
  encoded: { [key: string]: Encoded };
}

export interface DreddaHolds {
  /** settings/app: null when not set. */
  timeZone: string | null;
  currency: string | null;
  /** Every document Dredda holds in the file's collections. */
  docs: HeldDoc[];
}

/** The data fixes Dredda's own code knows, by ID: running one twice must be the same fix. */
export const KNOWN_MIGRATIONS: Record<string, { version: number; what: string }> = {
  flowTypesV1: { version: 1, what: 'flow types on baskets and items' },
};

export type BlockerKind = 'zone' | 'currency' | 'refused' | 'link' | 'clash' | 'unaccounted' | 'migration';

export interface Blocker {
  kind: BlockerKind;
  /** The record it is about, when there is one. */
  path?: string;
  message: string;
}

export interface Double {
  /** The transaction in the file. */
  path: string;
  /** The one already in Dredda with the same day, amount and wallet. */
  held: string;
  day: string;
  amount: number;
  walletId: string;
}

export interface Archive {
  path: string;
  name: string;
  /** The Dreda record with the same name, which takes its place. */
  dreda: string;
}

/** Older-shape record outside the ledger: brought in as Dreda had it (the rules' import exception lets it in). */
export interface Older {
  path: string;
  message: string;
}

/**
 * The ledger: Dredda's maths reads these, so the rules keep their checks for
 * imported records too and a record that fails them stops the import. Other
 * collections can hold records from before Dreda's rules asked for today's
 * shape; firestore.rules lets those in when they carry the running import's
 * batch, and the Check step lists them.
 */
export const LEDGER_RULES = new Set(['transactions', 'transfers', 'debts', 'debts/repayments', 'goals/lineItems', 'refs']);

/** A container both apps make under the same ID: Dreda's details go over Dredda's. */
export interface Merged {
  path: string;
  name: string;
  /** What Dredda already keeps in it, which stays. */
  items: number;
  entries: number;
}

export interface ImportCheck {
  /** Records per collection, as in the file. */
  counts: Record<string, number>;
  /** The manifest's warnings, with plain words. */
  warnings: (TransferWarning & { words: string })[];
  blockers: Blocker[];
  /** Older-shape records outside the ledger, brought in as they are. */
  older: Older[];
  /** Already in Dredda with the same content: not written again. */
  skip: string[];
  /** Dredda has money records the file does not: they stay, beside Dreda's, once the person agrees. */
  alongside: boolean;
  doubles: Double[];
  /** Dredda's starter wallets and categories with no entries and a Dreda twin: archived, not kept twice. */
  archive: Archive[];
  /** No entries in Dredda yet: Dreda's time zone and currency are taken. */
  fresh: boolean;
  /** Dredda's Unaccounted wallet has no entries: Dreda's takes its place. */
  mergeUnaccounted: boolean;
  /** Rates Dredda already has with other figures: the file's take their place (Undo puts them back). */
  replaced: string[];
  /** Containers both apps make themselves (Debt repayments): merged, never a stop. */
  managed: Merged[];
  /** Legacy collections Dredda does not read: counted and reported, not written. */
  notWritten: Record<string, number>;
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isList = (v: unknown) => Array.isArray(v);
const isTime = (v: unknown) => Boolean(v && typeof v === 'object' && typeof (v as { $ts?: unknown }).$ts === 'string');

/** What firestore.rules asks of a new document (createdBy is set to the signed-in user first). One message per problem. */
export function rulesProblems(collection: string, id: string, d: { [key: string]: Encoded }): string[] {
  const out: string[] = [];
  const need = (ok: boolean, message: string) => !ok && out.push(message);
  const positive = (field: string) => need(isNum(d[field]) && (d[field] as number) > 0, `${field} must be a number above 0`);
  const oneOf = (field: string, values: string[]) => need(values.includes(d[field] as string), `${field} must be one of ${values.join(', ')}`);
  switch (collection) {
    case 'transactions':
      positive('amount');
      oneOf('direction', ['Inflow', 'Outflow']);
      need(typeof d.accountId === 'string', 'accountId must be a wallet ID');
      break;
    case 'transfers':
      positive('amount');
      need(typeof d.fromAccountId === 'string', 'fromAccountId must be a wallet ID');
      need(typeof d.toAccountId === 'string', 'toAccountId must be a wallet ID');
      break;
    case 'transactionTemplates':
      need(typeof d.name === 'string', 'name must be text');
      oneOf('type', ['expense', 'income', 'transfer', 'savings']);
      break;
    case 'allocations':
      positive('amount');
      need(isList(d.months), 'months must be a list');
      break;
    case 'overspendJustifications':
      need(typeof d.month === 'string', 'month must be text');
      positive('overspendAmount');
      need(isList(d.items), 'items must be a list');
      oneOf('status', ['settled', 'partially_settled', 'reverted']);
      oneOf('reason', ['unexpected_cost', 'price_increase', 'emergency', 'plan_too_low', 'impulse', 'other']);
      oneOf('awareness', ['conscious', 'discovered_later']);
      oneOf('avoidability', ['avoidable', 'partly', 'unavoidable']);
      break;
    case 'plannedPayments':
      need(isNum(d.amount), 'amount must be a number');
      oneOf('frequency', ['Once', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly']);
      need(typeof d.categoryId === 'string', 'categoryId must be a category ID');
      break;
    case 'budgetMonths':
      need(/^[0-9]{4}-[0-9]{2}$/.test(id), 'its ID must be a month, yyyy-mm');
      need(isList(d.lineKeys), 'lineKeys must be a list');
      break;
    case 'paymentQueue':
      need(isNum(d.amount) && (d.amount as number) >= 0, 'amount must be a number, 0 or more');
      oneOf('status', ['ready', 'confirmed', 'skipped', 'postponed']);
      break;
    case 'goals':
      need(typeof d.name === 'string', 'name must be text');
      break;
    case 'goals/lineItems':
    case 'debts/repayments':
      need(isNum(d.amount), 'amount must be a number');
      break;
    case 'debts':
      need(isNum(d.principalAmount), 'principalAmount must be a number');
      oneOf('debtType', ['cash', 'existing']);
      break;
    case 'incomeLines':
      need(typeof d.name === 'string', 'name must be text');
      need(isNum(d.amount), 'amount must be a number');
      break;
    case 'savingsGoals':
      need(typeof d.name === 'string', 'name must be text');
      positive('target');
      need(typeof d.walletId === 'string', 'walletId must be a wallet ID');
      break;
    case 'moveResolutions':
      positive('amount');
      need(typeof d.month === 'string', 'month must be text');
      break;
    case 'refs':
      for (const k of ['kind', 'collection', 'docId', 'path']) need(k in d, `${k} is missing`);
      need(isTime(d.createdAt), 'createdAt must be a time');
      break;
  }
  return out;
}

/** A warning from the manifest in plain words. Kinds Dredda does not know are shown as they are. */
export function warningWords(w: TransferWarning): string {
  switch (w.kind) {
    case 'balance_mismatch':
      return `The balance Dreda stored for ${w.path} is not what its entries add up to. ${w.detail}`;
    case 'missing_link':
      return `${w.path} points at something that is not in the file (${w.field}). ${w.detail}`;
    case 'repaid_mismatch':
      return `The amount repaid Dreda stored for ${w.path} is not what its repayments add up to. ${w.detail}`;
    case 'no_ref':
      return `${w.path} has no record ID in Dreda yet. It comes across as it is.`;
    default:
      return `${String(w.kind)}: ${w.path}, ${w.field}. ${w.detail}`;
  }
}

const dayOf = (v: Encoded | undefined, timeZone: string) => {
  const ts = v && typeof v === 'object' && !Array.isArray(v) && typeof v.$ts === 'string' ? Date.parse(v.$ts) : NaN;
  if (Number.isNaN(ts)) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};

const asDoc = (r: { path: string; collection: string; id: string; parentId: string | null; encoded: { [key: string]: Encoded } }): TransferDoc => ({ path: r.path, collection: r.collection, id: r.id, parentId: r.parentId, data: r.encoded });

export function checkImport(pkg: TransferPackage, held: DreddaHolds, defaults: { timeZone: string }): ImportCheck {
  const m = pkg.manifest;
  const rows = pkg.rows;
  const blockers: Blocker[] = [];
  const counts = countsOf(rows);
  const heldByPath = new Map(held.docs.map((d) => [d.path, d]));
  const inFile = new Set(rows.map((r) => r.path));

  // What Dredda holds that counts as entries.
  const heldList = (c: string) => held.docs.filter((d) => d.collection === c);
  const entriesIn = new Set<string>();
  for (const t of heldList('transactions')) entriesIn.add(String(t.encoded.accountId));
  for (const t of heldList('transfers')) {
    entriesIn.add(String(t.encoded.fromAccountId));
    entriesIn.add(String(t.encoded.toAccountId));
  }
  const categoriesUsed = new Set<string>();
  for (const t of [...heldList('transactions'), ...heldList('goals/lineItems'), ...heldList('plannedPayments')]) if (str(t.encoded.categoryId)) categoriesUsed.add(String(t.encoded.categoryId));
  const fresh = ['transactions', 'transfers', 'debts'].every((c) => heldList(c).length === 0);

  // Time zone and currency: stored months depend on the time zone.
  if (!fresh) {
    const zone = held.timeZone ?? defaults.timeZone;
    if (zone !== m.timeZone) blockers.push({ kind: 'zone', message: `Dredda uses the time zone ${zone} and Dreda used ${m.timeZone}. Months are worked out in the time zone, so set Dredda's to ${m.timeZone} in Settings, Preferences (or Dreda's to ${zone} and export again).` });
    const cur = held.currency;
    if (cur && m.currency.default && cur !== m.currency.default) blockers.push({ kind: 'currency', message: `Dredda's home currency is ${cur} and Dreda's was ${m.currency.default}. Set Dredda's to ${m.currency.default} first (or Dreda's to ${cur} and export again).` });
  }

  // Records the rules would refuse: in the ledger they stop the import; elsewhere they come in as they are.
  const older: Older[] = [];
  for (const r of rows) {
    if (NOT_WRITTEN.has(r.collection)) continue;
    for (const p of rulesProblems(r.collection, r.id, r.encoded)) {
      const message = `${r.path} (${r.file}, line ${r.line}): ${p}.`;
      if (LEDGER_RULES.has(r.collection)) blockers.push({ kind: 'refused', path: r.path, message });
      else older.push({ path: r.path, message });
    }
  }

  // Links: to a record in the file or already in Dredda.
  const merged: TransferDoc[] = [...rows.map(asDoc), ...held.docs.filter((d) => !inFile.has(d.path)).map(asDoc)];
  const byCollection = new Map<string, TransferDoc[]>();
  for (const d of merged) byCollection.set(d.collection, [...(byCollection.get(d.collection) ?? []), d]);
  for (const w of transferWarnings(byCollection)) {
    if (w.kind === 'missing_link' && inFile.has(w.path)) blockers.push({ kind: 'link', path: w.path, message: `${w.path} (${w.field}): ${w.detail} It is not in the file or in Dredda.` });
  }

  // Data fixes: the same ID must be the same fix.
  for (const r of rows.filter((x) => x.collection === 'migrations')) {
    const known = KNOWN_MIGRATIONS[r.id];
    if (known && r.encoded.version !== known.version)
      blockers.push({ kind: 'migration', path: r.path, message: `Dreda's data fix ${r.id} is version ${String(r.encoded.version ?? 'none')}, and Dredda's fix with that ID (${known.what}) is version ${known.version}. They are not the same fix, so the import stops here.` });
  }

  // Records already in Dredda.
  const skip: string[] = [];
  const replaced: string[] = [];
  const managed: Merged[] = [];
  let mergeUnaccounted = false;
  for (const r of rows) {
    const h = heldByPath.get(r.path);
    if (!h) continue;
    // Settings and managed containers are merged: Dredda's own fields on them stay, so only Dreda's fields are compared.
    const fields = comparedFields(r.path, r.encoded);
    if (fields) {
      if (sameRecord(r.encoded, h.encoded, fields)) skip.push(r.path);
      else if (MANAGED.has(r.path))
        managed.push({
          path: r.path,
          name: String(h.encoded.name ?? r.encoded.name ?? r.id),
          items: heldList('goals/lineItems').filter((i) => !inFile.has(i.path) && (r.collection === 'goals' ? i.parentId === r.id : i.encoded.categoryId === r.id)).length,
          entries: heldList('transactions').filter((t) => !inFile.has(t.path) && (r.collection === 'goals' ? (t.encoded.bucketItem as { bucketId?: unknown } | null | undefined)?.bucketId === r.id : t.encoded.categoryId === r.id)).length,
        });
      continue;
    }
    if (sameRecord(r.encoded, h.encoded)) {
      skip.push(r.path);
      continue;
    }
    if (REPLACED.has(r.collection)) {
      replaced.push(r.path);
      continue;
    }
    if (r.path === 'accounts/unjustified') {
      if (!entriesIn.has('unjustified') && !h.encoded.currentBalance) mergeUnaccounted = true;
      else blockers.push({ kind: 'unaccounted', path: r.path, message: 'Dredda\'s Unaccounted money already has entries, so Dreda\'s cannot take its place. Clear Dredda\'s unaccounted balance first.' });
      continue;
    }
    blockers.push({ kind: 'clash', path: r.path, message: `${r.path} is already in Dredda with other content. The import stops rather than change it.` });
  }

  // Starter wallets and categories: no entries, a Dreda twin by name.
  const archive: Archive[] = [];
  const nameKey = (v: Encoded | undefined) => String(v ?? '').trim().toLowerCase();
  for (const [collection, used] of [
    ['accounts', entriesIn],
    ['categories', categoriesUsed],
  ] as const) {
    const dreda = rows.filter((r) => r.collection === collection);
    for (const h of heldList(collection)) {
      if (inFile.has(h.path) || h.id === 'unjustified' || h.encoded.archived === true || used.has(h.id)) continue;
      const twin = dreda.find((r) => nameKey(r.encoded.name) === nameKey(h.encoded.name) && (collection === 'accounts' || r.encoded.transactionType === h.encoded.transactionType));
      if (twin) archive.push({ path: h.path, name: String(h.encoded.name ?? ''), dreda: twin.path });
    }
  }
  const archived = new Set(archive.map((a) => a.path));

  // Dredda's own money records that stay beside Dreda's.
  const own = held.docs.filter((d) => MONEY_RECORDS.includes(d.collection) && !inFile.has(d.path) && !archived.has(d.path) && d.id !== 'unjustified');
  const alongside = own.length > 0;
  const doubles: Double[] = [];
  if (alongside) {
    const zone = m.timeZone;
    const mine = own.filter((d) => d.collection === 'transactions');
    for (const r of rows.filter((x) => x.collection === 'transactions')) {
      const day = dayOf(r.encoded.date, zone);
      const twin = mine.find((h) => dayOf(h.encoded.date, zone) === day && h.encoded.accountId === r.encoded.accountId && Math.abs(Number(h.encoded.amount) - Number(r.encoded.amount)) < 0.005);
      if (day && twin) doubles.push({ path: r.path, held: twin.path, day, amount: Number(r.encoded.amount), walletId: String(r.encoded.accountId) });
    }
  }

  const notWritten = Object.fromEntries([...NOT_WRITTEN].filter((c) => counts[c]).map((c) => [c, counts[c]]));
  return { counts, warnings: m.warnings.map((w) => ({ ...w, words: warningWords(w) })), blockers, older, skip, alongside, doubles, archive, fresh, mergeUnaccounted, replaced, managed, notWritten };
}

/** "8 transactions" with the Check step's label. */
export const countLine = (collection: string, n: number) => `${COLLECTION_LABEL[collection] ?? collection}: ${n}`;

export type { PackageRow };
