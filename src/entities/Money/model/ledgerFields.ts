// What the Transactions list can be filtered and sorted by, for Dreda's
// list engine (src/core/shared/listQuery/engine.ts). The ids match Dreda's
// own transactions list where they mean the same thing (name, note,
// amount, direction, bucket, category, method, date), so a sort or filter
// saved in Dreda still applies. Pure.

import { dateRange, type DateValue, type FieldDef, type Group, type ListQuery, type Rule } from '@/src/core/shared/listQuery/engine';
import { budgetKindOf, KIND_FILTERS } from './budgetKind';
import type { LedgerRow } from './ledger';

export interface LedgerLookups {
  wallets: { id: string; name: string }[];
  baskets: { id: string; name: string }[];
  items: { id: string; name: string; bucketId: string }[];
  categories: { id: string; name: string }[];
  investments?: { id: string; name: string }[];
}

const TYPE_OF = { income: 'income', expense: 'expense', savings: 'savings', transfer: 'transfer' } as const;

const byName = <X extends { name: string }>(list: X[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));

/** The Basket filter's choice for an expense in no basket (Analytics uses the same word). */
export const NO_BASKET = 'none';

/** In the order the design's Add filter menu lists them. */
export function ledgerFields({ wallets, baskets, items, categories, investments = [] }: LedgerLookups): FieldDef<LedgerRow>[] {
  return [
    { id: 'method', label: 'Wallet', type: 'select', get: (r) => r.walletIds[0] ?? null, options: wallets.map((w) => ({ value: w.id, label: w.name })) },
    // An expense with no basket answers "Not in a basket", as its row says; income and transfers never have one.
    {
      id: 'bucket',
      label: 'Basket',
      type: 'select',
      get: (r) => r.bucketId ?? (r.kind === 'expense' && !r.debt ? NO_BASKET : null),
      options: [...byName(baskets).map((b) => ({ value: b.id, label: b.name })), { value: NO_BASKET, label: 'Not in a basket' }],
    },
    { id: 'item', label: 'Basket item', type: 'select', get: (r) => r.itemId, options: byName(items).map((i) => ({ value: i.id, label: i.name })) },
    { id: 'category', label: 'Category', type: 'select', get: (r) => r.categoryId, options: byName(categories).map((c) => ({ value: c.id, label: c.name })) },
    // Money put into an investment or back from it (issue 11).
    { id: 'investment', label: 'Investment', type: 'select', get: (r) => r.investment?.id ?? null, options: byName(investments).map((i) => ({ value: i.id, label: i.name })) },
    {
      id: 'direction',
      label: 'Type',
      type: 'select',
      get: (r) => TYPE_OF[r.kind],
      options: [
        { value: 'expense', label: 'Expense' },
        { value: 'income', label: 'Income' },
        { value: 'savings', label: 'Savings' },
        { value: 'transfer', label: 'Transfer' },
      ],
    },
    // Kind (build brief B2): an emergency answers both Not planned and
    // Emergencies only; narrowKinds makes the second narrow the first.
    {
      id: 'kind',
      label: 'Kind',
      type: 'select',
      get: (r) => {
        const k = budgetKindOf(r);
        return k === 'emergency' ? ['notPlanned', 'emergencies'] : k;
      },
      options: KIND_FILTERS,
    },
    { id: 'date', label: 'Date', type: 'date', get: (r) => r.date },
    { id: 'amount', label: 'Amount', type: 'currency', get: (r) => Math.abs(r.amount) },
    { id: 'name', label: 'Name', type: 'text', get: (r) => r.title, searchable: true },
    { id: 'note', label: 'Note', type: 'text', get: (r) => r.note, searchable: true },
    // Searched too, without being a filter of its own.
    { id: 'walletName', label: 'Wallet name', type: 'text', get: (r) => `${r.wallet} ${r.toWallet}`, searchable: true, filterable: false, sortable: false },
    { id: 'basketName', label: 'Basket name', type: 'text', get: (r) => `${r.basket} ${r.category}`, searchable: true, filterable: false, sortable: false },
  ];
}

/** Newest first, no filters: Dreda's default for the same list. */
export const LEDGER_DEFAULTS: ListQuery = {
  filters: [],
  advanced: null,
  sorts: [{ id: 'default-date', field: 'date', dir: 'desc' }],
  search: '',
};

/** Dreda's id for this list, so a saved setup follows the person across. */
export const LEDGER_LIST_ID = 'transactions-all';

/**
 * The date window a date filter asks for, so exactly that window is read
 * (records older than the newest page are found too). From Dreda's
 * logic/transactionHistory/useLogic.ts.
 */
export function dateWindow(query: ListQuery, now: Date): { from: number; to: number } | null {
  const rule = query.filters.find((r) => r.field === 'date' && r.value);
  if (!rule) return null;
  const [start, end] = dateRange(rule.value as DateValue, now);
  if (rule.op === 'is' || rule.op === 'within') return { from: start.getTime(), to: end.getTime() };
  if (rule.op === 'after' || rule.op === 'on_or_after') return { from: start.getTime(), to: now.getTime() + 366 * 86400000 };
  return null;
}

/** "Emergencies only" sits under Not planned and narrows it: where a Kind
 *  rule has both, only emergencies pass. Other rules are left as they are. */
export function narrowKinds(query: ListQuery, field = 'kind', broad = 'notPlanned'): ListQuery {
  const narrow = <R extends Rule | Group>(r: R): R => {
    if (r.kind === 'group') return { ...r, rules: r.rules.map(narrow) };
    const v = r.value;
    if (r.field !== field || !Array.isArray(v) || !v.includes('emergencies') || !v.includes(broad)) return r;
    return { ...r, value: v.filter((x) => x !== broad) };
  };
  return { ...query, filters: query.filters.map(narrow), advanced: query.advanced ? narrow(query.advanced) : null };
}
