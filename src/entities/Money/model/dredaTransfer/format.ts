// dreda-transfer v1 (reference/dreda/DREDA-TRANSFER-FORMAT.md): the
// collections in file order, and the Dredda section's extra collections
// for a full backup. Pure.

export const TRANSFER_FORMAT = 'dreda-transfer';
export const TRANSFER_VERSION = 1;

export interface TransferCollection {
  /** The collection path without IDs, e.g. "goals/lineItems". */
  collection: string;
  /** Only these documents (settings). */
  docIds?: string[];
  /** A file only when the collection has documents (legacy collections). */
  onlyIfAny?: boolean;
  /** Written by Dredda's full backup only (the format's Dredda section). */
  dredda?: boolean;
}

/** Every money collection, in file order: Dreda's, then the Dredda section's. */
export const TRANSFER_COLLECTIONS: TransferCollection[] = [
  { collection: 'settings', docIds: ['app', 'finance', 'moves', 'notifications'] },
  { collection: 'accounts' },
  { collection: 'categories' },
  { collection: 'incomeLines' },
  { collection: 'savingsGoals' },
  { collection: 'goals' },
  { collection: 'goals/lineItems' },
  { collection: 'debts' },
  { collection: 'debts/repayments' },
  { collection: 'debts/activity' },
  { collection: 'transactions' },
  { collection: 'transfers' },
  { collection: 'allocations' },
  { collection: 'overspendJustifications' },
  { collection: 'transactionTemplates' },
  { collection: 'plannedPayments' },
  { collection: 'budgetMonths' },
  { collection: 'paymentQueue' },
  { collection: 'moveResolutions' },
  { collection: 'exchangeRates' },
  { collection: 'reconciliations' },
  { collection: 'auditReports' },
  { collection: 'migrations' },
  { collection: 'budgetRules', onlyIfAny: true },
  { collection: 'budgetPlans', onlyIfAny: true },
  { collection: 'investments', dredda: true },
  { collection: 'exchanges', dredda: true },
  { collection: 'rateHistory', dredda: true },
  { collection: 'refs' },
];

export const STATS_COLLECTIONS = ['stats', 'statsMonthly', 'statsBudgetProgress'] as const;

/** Legacy: Dredda reads neither and its rules refuse writes, so they are counted and reported, not written. */
export const NOT_WRITTEN = new Set(['budgetRules', 'budgetPlans']);

/** Rates every account already has and the daily update writes again: the file's take their place, and Undo puts the ones before back. */
export const REPLACED = new Set(['exchangeRates', 'rateHistory']);

/**
 * Containers both apps make themselves, under the same fixed ID (debtSchedule.ts,
 * investmentWrites.ts): Dreda's details are merged over Dredda's, what Dredda
 * keeps inside stays, and Undo puts Dredda's own back. The Unaccounted wallet
 * holds money, so it has its own check.
 */
export const MANAGED = new Set(['categories/debt-repayments', 'goals/debt-repayments', 'categories/investments', 'categories/investment-returns']);

/** A managed basket's figures, worked out from its items (recalcBucketTotals): never compared, as both apps' items count. */
const BASKET_TOTALS = new Set(['totalAmount', 'lineItemCount', 'completedLineItemCount', 'amountCompleted', 'updatedAt']);

/** The fields to compare on a record the import merges (undefined: all of them). */
export function comparedFields(path: string, record: object): string[] | undefined {
  if (path.startsWith('settings/')) return Object.keys(record);
  if (MANAGED.has(path)) return Object.keys(record).filter((k) => !path.startsWith('goals/') || !BASKET_TOTALS.has(k));
  return undefined;
}

/** The order the import writes in (the brief's list): settings first, refs last. */
export const WRITE_ORDER = [
  'settings',
  'categories',
  'accounts',
  'incomeLines',
  'savingsGoals',
  'goals',
  'goals/lineItems',
  'debts',
  'transactions',
  'transfers',
  'debts/repayments',
  'debts/activity',
  'allocations',
  'overspendJustifications',
  'transactionTemplates',
  'plannedPayments',
  'budgetMonths',
  'paymentQueue',
  'moveResolutions',
  'exchangeRates',
  'reconciliations',
  'auditReports',
  'migrations',
  'investments',
  'exchanges',
  'rateHistory',
  'budgetRules',
  'budgetPlans',
  'refs',
];

/** The money records whose IDs decide "already in Dredda" (not settings, refs or bookkeeping). */
export const MONEY_RECORDS = ['accounts', 'categories', 'incomeLines', 'savingsGoals', 'goals', 'goals/lineItems', 'debts', 'debts/repayments', 'transactions', 'transfers'];

export const fileOfCollection = (collection: string) => `${collection.replace(/\//g, '__')}.csv`;

export interface TransferPlace {
  /** e.g. "goals/abc/lineItems/xyz". */
  path: string;
  /** The collection path without IDs, e.g. "goals/lineItems". */
  collection: string;
  id: string;
  /** The parent document's ID; null at the top level. */
  parentId: string | null;
}

/** Splits a path under users/{uid} into its collection, ID and parent ID. */
export function placeOf(path: string): TransferPlace {
  const parts = path.split('/');
  if (parts.length < 2 || parts.length % 2 !== 0 || parts.some((p) => !p)) throw new Error(`"${path}" is not a document path`);
  return {
    path,
    collection: parts.filter((_, i) => i % 2 === 0).join('/'),
    id: parts[parts.length - 1],
    parentId: parts.length > 2 ? parts[parts.length - 3] : null,
  };
}

/** Codepoint order, never the locale's. */
export const byCodepoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const CHANGED_FILE = 'This file was changed after Dreda made it. Export it again from Dreda and use that file as it is.';

/** What each collection is called on the Check step. */
export const COLLECTION_LABEL: Record<string, string> = {
  settings: 'Settings',
  accounts: 'Wallets',
  categories: 'Categories',
  incomeLines: 'Income lines',
  savingsGoals: 'Savings goals',
  goals: 'Baskets',
  'goals/lineItems': 'Basket items',
  debts: 'Debts',
  'debts/repayments': 'Repayments',
  'debts/activity': 'Debt history',
  transactions: 'Transactions',
  transfers: 'Transfers',
  allocations: 'Budget moves',
  overspendJustifications: 'Overspends explained',
  transactionTemplates: 'Templates',
  plannedPayments: 'Planned payments',
  budgetMonths: 'Months set up',
  paymentQueue: 'Payments ready',
  moveResolutions: 'Moves paid another way',
  exchangeRates: 'Exchange rates',
  reconciliations: 'Balance checks',
  auditReports: 'Reports',
  migrations: 'Data fixes already run',
  budgetRules: 'Old budget rules',
  budgetPlans: 'Old month budgets',
  investments: 'Investments',
  exchanges: 'Exchanges',
  rateHistory: 'Daily rates',
  refs: 'Record IDs',
};
