// The old database as the move reads it: every money document, decoded, in
// its collection. From a backup's rows or from Firestore, the same shape.

import { buildLegacyLinks } from '@/src/core/shared/budget/monthBudget';
import type {
  FirestoreAccount, FirestoreAllocation, FirestoreBucket, FirestoreBucketLineItem, FirestoreBudgetMonth, FirestoreCategory, FirestoreDebt, FirestoreDebtActivity, FirestoreExchange, FirestoreExchangeRate, FirestoreGoal, FirestoreIncomeLine,
  FirestoreInvestment, FirestoreMigration, FirestoreMoveResolution, FirestoreOverspendJustification, FirestorePaymentQueueEntry, FirestoreRateDay, FirestoreReconciliation, FirestoreRepayment, FirestoreTransaction, FirestoreTransactionTemplate, FirestoreTransfer,
} from '@/src/core/shared/firestore/types';
import type { Basket, Category, Change, Check, Day, Entry, History, Item, Ledger, Month, MonthRecord, Period, Rates, Wallet } from '../types';

export interface OldDoc {
  /** Under users/{uid}, such as "goals/abc/lineItems/xyz". */
  path: string;
  collection: string;
  id: string;
  parentId: string | null;
  data: Record<string, unknown>;
}

type WithId<T> = Omit<T, 'id'> & { id: string };

export interface OldRecords {
  settings: Record<string, Record<string, unknown>>;
  accounts: WithId<FirestoreAccount>[];
  categories: WithId<FirestoreCategory>[];
  incomeLines: WithId<FirestoreIncomeLine>[];
  savingsGoals: WithId<FirestoreGoal>[];
  baskets: WithId<FirestoreBucket>[];
  /** goalId is the basket it is stored under. */
  items: WithId<FirestoreBucketLineItem>[];
  debts: WithId<FirestoreDebt>[];
  repayments: WithId<FirestoreRepayment>[];
  activity: (WithId<FirestoreDebtActivity> & { debtId: string })[];
  transactions: WithId<FirestoreTransaction>[];
  transfers: WithId<FirestoreTransfer>[];
  allocations: WithId<FirestoreAllocation>[];
  justifications: WithId<FirestoreOverspendJustification>[];
  templates: WithId<FirestoreTransactionTemplate>[];
  budgetMonths: WithId<FirestoreBudgetMonth>[];
  paymentQueue: WithId<FirestorePaymentQueueEntry>[];
  moveResolutions: WithId<FirestoreMoveResolution>[];
  exchangeRates: WithId<FirestoreExchangeRate>[];
  rateHistory: WithId<FirestoreRateDay>[];
  reconciliations: WithId<FirestoreReconciliation>[];
  investments: WithId<FirestoreInvestment>[];
  exchanges: WithId<FirestoreExchange>[];
  migrations: WithId<FirestoreMigration>[];
  /** Collections the ledger does not take, by how many records they hold. They stay in the backup. */
  left: Record<string, number>;
}

const PLACE: Record<string, Exclude<keyof OldRecords, 'settings' | 'left'>> = {
  accounts: 'accounts', categories: 'categories', incomeLines: 'incomeLines', savingsGoals: 'savingsGoals', goals: 'baskets', 'goals/lineItems': 'items', debts: 'debts', 'debts/repayments': 'repayments', 'debts/activity': 'activity',
  transactions: 'transactions', transfers: 'transfers', allocations: 'allocations', overspendJustifications: 'justifications', transactionTemplates: 'templates', budgetMonths: 'budgetMonths', paymentQueue: 'paymentQueue',
  moveResolutions: 'moveResolutions', exchangeRates: 'exchangeRates', rateHistory: 'rateHistory', reconciliations: 'reconciliations', investments: 'investments', exchanges: 'exchanges', migrations: 'migrations',
};

export function oldRecords(docs: OldDoc[]): OldRecords {
  const out = { settings: {}, left: {} } as unknown as OldRecords;
  for (const k of Object.values(PLACE)) (out[k] as unknown[]) = [];
  for (const d of docs) {
    if (d.collection === 'settings') {
      out.settings[d.id] = d.data;
      continue;
    }
    const k = PLACE[d.collection];
    if (!k) {
      out.left[d.collection] = (out.left[d.collection] ?? 0) + 1;
      continue;
    }
    const parent = d.collection === 'goals/lineItems' ? { goalId: d.parentId } : d.collection.startsWith('debts/') ? { debtId: d.parentId } : {};
    (out[k] as unknown[]).push({ ...d.data, ...parent, id: d.id });
  }
  // Before entries kept their line, a line kept its payments. Those links are as good.
  const byBucket: Record<string, OldRecords['items']> = {};
  for (const i of out.items) (byBucket[i.goalId] ??= []).push(i);
  const legacy = buildLegacyLinks(byBucket as never);
  for (const t of [...out.transactions, ...out.transfers]) {
    const at = t.bucketItem ? null : legacy.get(t.id);
    if (at) t.bucketItem = { bucketId: at.bucketId, itemId: at.itemId };
  }
  // A debt owed to you can be saved with no plan at all.
  for (const d of out.debts) d.paymentPlan ??= { type: 'none' };
  return out;
}

// ---- what people answer

export interface MoveAnswers {
  /** Debts that were deleted while their entries stayed. */
  rebuildDebts?: { newId: string; name: string; direction: 'owe' | 'owed'; moneyInEntryIds: string[]; repaymentEntryIds: string[]; /** Owed before Dredda, with no entry. */ startsOffBook?: number; /** Of what was repaid. */ interest?: number }[];
  /** Money lent that was saved as an ordinary expense. */
  moneyLent?: { newId: string; name: string; lentEntryIds: string[]; paidBackEntryIds?: string[]; /** Paid back with no entry: one is made. */ paidBack?: { amount: number; day: Day; walletId: string }; cancelled?: number; /** Not paid back yet: it stays open, owed to you. */ open?: boolean }[];
  /** Loans received, joined to their debt. `borrowed`: what was really borrowed, when the debt says another amount. */
  joinLoans?: { debtId: string; entryIds: string[]; borrowed?: number; writtenOff?: number }[];
  /** The real wallet of an expense paid from Unaccounted. */
  walletOf?: Record<string, string>;
  /** Money cleared from Unaccounted stops being asked about. Default: yes. */
  acceptCleared?: boolean;
  /** How a line is spent, by its ID. */
  behaviour?: Record<string, 'at_once' | 'in_parts' | 'bit_by_bit' | 'if_needed'>;
  /** Returns that never came, by investment. */
  missedReturns?: Record<string, Day[]>;
  /** An income line that is really an investment's returns. */
  returnsLine?: { lineId: string; investmentId: string }[];
  /** The days or months an entry pays, when the records do not say. */
  periodsOf?: Record<string, Period[]>;
  /** Months of a line that are settled, though less was paid than planned. */
  closeMonths?: Record<string, Month[]>;
  /** Plans that were moved by mistake. */
  undoMoves?: string[];
  /** More repaid than borrowed: false when it was a mistake, not interest. Default: interest. */
  extraRepaid?: Record<string, 'interest' | 'charges' | 'mistake'>;
  /** Nobody is asked (settle.ts): an old entry the ledger has no place for is put right where that changes no balance. */
  settle?: boolean;
}

export interface Question {
  kind: 'deleted_debt' | 'loan_amount' | 'borrowed_no_debt' | 'wallet_unknown' | 'money_lent' | 'extra_repaid' | 'income_twice' | 'no_place' | 'refused' | 'short_cover' | 'extra_return';
  /** The records it is about. */
  ids: string[];
  words: string;
  /** What the move does when nobody answers. */
  unless: string;
  /** A wrong guess would change a balance or what someone owes. */
  needed: boolean;
}

export interface KindOfLine {
  itemId: string;
  name: string;
  basket: string;
  was: string | null;
  now: string;
  why: string;
  /** Different from how it behaves today. */
  differs: boolean;
}

export interface MoveReport {
  kinds: KindOfLine[];
  /** What was done that a person may want to know, in plain lines. */
  notes: string[];
  /** Why a figure is meant to differ, by the proof's key. */
  reasons: Record<string, string>;
  /** Old entries that are not entries now, with where they went. */
  became: Record<string, string>;
  /** Collections left in the backup, and how many records. */
  left: Record<string, number>;
}

export interface LedgerRecords {
  ledger: Ledger;
  wallets: Wallet[];
  entries: Entry[];
  baskets: Basket[];
  items: Item[];
  changes: Change[];
  categories: Category[];
  checks: Check[];
  months: MonthRecord[];
  rates: Rates[];
  history: History[];
  /** The person's own settings, for settings/app. */
  person: { shownCurrency: string; hideAmounts: boolean; firstStart: Record<string, unknown>; notifications: Record<string, unknown> };
}

export interface MoveContext {
  ledgerId: string;
  uid: string;
  name: string;
  /** When the move runs. Everything made by it carries this time. */
  now: import('firebase/firestore').Timestamp;
  batchId: string;
}
