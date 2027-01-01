// Dredda's new database: the shape of every record.
// Built in group L1 as src/core/ledger/types.ts, which is now the one place shapes are defined.
//
// Money amounts are plain numbers, always above 0, rounded to 2 decimals when saved.
// Anything that can be worked out is not stored. The only exceptions are a wallet's balance and a closed month.

import type { Timestamp } from 'firebase/firestore';

/** '2026-12-24': the day where it happened. Travel never shifts it. */
export type Day = string;
/** '2026-12' */
export type Month = string;
/** What an entry pays or answers: a Month for lines that repeat monthly or less often, a Day for anything more often. */
export type Period = Day | Month;
export type Visibility = 'visible' | 'archived' | 'deleted';

// ---------- ledgers/{ledgerId}

export type Role = 'owner' | 'editor' | 'viewer';

export interface Ledger {
  id: string;
  name: string;
  kind: 'personal' | 'shared';
  homeCurrency: string;
  timeZone: string;
  /** The least to keep each month (Forecast). */
  cushion: number | null;
  members: Record<string, { role: Role; name: string }>;
  /** The same people as a list, for the query that finds someone's ledgers. */
  memberIds: string[];
  /** 'moving' while records are being brought in: the rules let wallet balances be written directly, and screens do not open. */
  status: 'moving' | 'active';
  /** The move or import writing to it now. */
  batchId: string | null;
  createdBy: string;
  createdAt: Timestamp;
}

// ---------- ledgers/{ledgerId}/wallets/{id}

export interface Wallet {
  id: string;
  name: string;
  shortName: string | null;
  type: 'current' | 'mobile_money' | 'cash' | 'savings' | 'prepaid' | 'travel';
  currency: string;
  /** Changes only in the same save as an entry. Must always equal the sum of its entries. */
  balance: number;
  /** The entry that last changed the balance. The rules check it. */
  lastEntryId: string | null;
  /** Its money counts as savings. */
  blocked: boolean;
  visibility: Visibility;
  use: string | null;
  colour: string | null;
  notes: string | null;
  /** Whose wallet it is, in a shared ledger. */
  holderId: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ---------- ledgers/{ledgerId}/entries/{id}

export type EntryType = 'in' | 'out' | 'transfer' | 'set_aside' | 'off_book' | 'adjustment';

export type EntryReason =
  | 'opening' // adjustment: what a wallet held before Dredda
  | 'unexplained' // adjustment: found by a balance check
  | 'accepted' // adjustment: unexplained, and the person said to stop asking
  | 'already_owed' // off book: a debt that started before Dredda
  | 'before_dredda' // off book: money put in or returned before Dredda
  | 'kept_by_lender' // off book: part of a loan that never arrived
  | 'written_off' // off book: the lender let it go, or you let someone off
  | 'outside_dredda' // off book: paid with money Dredda never saw
  | 'pay_myself_back' // off book: added to what you owe yourself
  | 'let_go'; // off book: the rest of it dropped

export interface Entry {
  id: string; // made on the phone, so the same save sent twice is one entry. Never changes.
  type: EntryType;
  day: Day;
  at: Timestamp;
  /** The month it counts in. Usually day's month; salary of 24 December can say '2027-01'. */
  month: Month;
  fromWalletId: string | null;
  toWalletId: string | null;
  /** fromWalletId and toWalletId, without blanks or repeats. For the wallet page's query. */
  walletIds: string[];
  /** In fromWallet's currency when there is one, otherwise toWallet's, otherwise the item's. */
  amount: number;
  /** What arrived, in toWallet's currency. Only when the two currencies differ. */
  toAmount: number | null;
  /** On top of amount, taken from fromWallet. 0 when there is none. Never on an entry with no fromWallet. */
  fee: number;
  /** What the money is for. */
  forItemId: string | null;
  forPeriods: Period[];
  /** How much of the item it pays, when the item is in another currency. */
  forAmount: number | null;
  /** Where the money came from. */
  sourceItemId: string | null;
  sourcePeriods: Period[];
  sourceHow: 'item' | 'suggested' | 'chosen' | null;
  /** type 'in' only: money back on something bought. */
  refund: boolean;
  categoryId: string | null;
  description: string;
  /** Unplanned spending only. null when skipped. */
  unplannedWhy: 'emergency' | 'necessary' | 'could_have_waited' | null;
  /** Income with no source only. */
  incomeKind: string | null;
  /** The part of a repayment that was interest. null: worked out from the debt's terms. */
  interest: number | null;
  reason: EntryReason | null;
  checkId: string | null;
  /** The unexplained entries this one explains. */
  explainsIds: string[];
  rateToBase: number | null;
  rateSource: 'market' | 'own' | null;
  /** Entries recorded together: they show, undo and delete together. */
  groupId: string | null;
  /** Two entries that move money between two ledgers. */
  pairId: string | null;
  batchId: string | null;
  importId: string | null;
  status: 'active' | 'deleted';
  /** 1 when made, plus 1 with each edit. */
  version: number;
  createdBy: string;
  createdAt: Timestamp;
  updatedBy: string;
  updatedAt: Timestamp;
}

// ---------- ledgers/{ledgerId}/baskets/{id}

export type BasketType = 'spending' | 'income' | 'savings' | 'debt' | 'investment' | 'transfer';
export type Every = 'day' | 'weekday' | 'week' | 'two_weeks' | 'twice_a_month' | 'month' | 'quarter' | 'year';

/** One schedule, from a day on. A change adds a new one; the past keeps its own. */
export interface Repeat {
  from: Day;
  every: Every;
  /** 'month', 'quarter', 'year': the day of the month (31 means the last day). 'twice_a_month': two days. Otherwise empty. */
  days: number[];
  until: Day | null;
}

export interface Basket {
  id: string;
  type: BasketType;
  name: string;
  description: string | null;
  /** The basket it sits inside. That basket must not sit inside another. */
  insideId: string | null;
  currency: string;
  visibility: Visibility;
  status: 'planned' | 'active' | 'closed' | 'did_not_happen';
  /** What its items follow unless they have their own. Empty: one time. */
  repeat: Repeat[];
  startsOn: Day | null;
  endsOn: Day | null;
  target: { amount: number | null; by: Day | null } | null;
  fixed: 'fixed' | 'variable' | null;
  defaults: { categoryId: string | null; walletId: string | null; sourceItemId: string | null };
  notes: string | null;
  debt: DebtPart | null; // only when type is 'debt'
  investment: InvestmentPart | null; // only when type is 'investment'
  savings: SavingsPart | null; // only when type is 'savings'
  income: { arrivesFromDay: number; arrivesToDay: number } | null; // only when type is 'income'
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** The terms src/core/viewmodels/debtInterest.ts works with. */
export interface DebtInterest {
  /** 12 means 12 %. */
  rate: number;
  ratePeriod: 'year' | 'month' | 'week' | 'day';
  method: 'simple' | 'compound';
  /** Only for compound. */
  compounding: 'daily' | 'weekly' | 'monthly' | 'yearly' | null;
  /** null: the day the debt starts. */
  startsOn: Day | null;
}

export interface DebtPart {
  direction: 'owe' | 'owed';
  /** true: Pay myself back. Kept out of every total of what is owed to others. */
  toYourself: boolean;
  with: string | null;
  interest: DebtInterest | null;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent' | null;
  /** For a loan not received yet: how sure, 0 to 100. */
  confidence: number | null;
}

export interface InvestmentPart {
  runBy: string | null;
  capitalBackOn: Day | null;
  closed: { on: Day; how: 'money_taken_out' | 'share_sold' | 'failed'; note: string | null } | null;
}

export interface SavingsPart {
  how: 'regular' | 'by_date' | 'whenever';
  floor: number | null;
  /** A claim on a wallet that follows its balance, so it cannot be entries. Shares of one wallet never pass 100. */
  share: { walletId: string; percent: number } | null;
}

// ---------- ledgers/{ledgerId}/items/{id}

/** in: money comes. out: money goes. hold: money is kept for it. move: between two wallets. */
export type Direction = 'in' | 'out' | 'hold' | 'move';
export type Behaviour = 'at_once' | 'in_parts' | 'bit_by_bit' | 'if_needed';

export interface PaidBy {
  itemId: string;
  /** null: as much as it needs. */
  amount: number | null;
}

export interface Item {
  id: string; // stays the same when it moves to another basket
  basketId: string;
  name: string;
  description: string | null;
  direction: Direction;
  /** Dated, oldest first. */
  behaviour: { from: Day; is: Behaviour }[];
  /** bit_by_bit only. 'any': no daily figure. A list: 1 is Monday, 7 is Sunday. */
  spendDays: 'working' | 'every' | 'any' | number[] | null;
  /** Dated, oldest first. */
  amounts: { from: Day; amount: number }[];
  currency: string | null;
  /** null: follow the basket. []: one time. */
  repeat: Repeat[] | null;
  /** One-time items only. */
  dueDate: Day | null;
  categoryId: string | null;
  fromWalletId: string | null;
  toWalletId: string | null;
  fee: number | null;
  /** Dated, oldest first. An empty list: not from an income. */
  paidBy: { from: Day; by: PaidBy[] }[];
  incomeKind: 'salary' | 'business' | 'freelance' | 'other' | null;
  certainty: { is: 'confirmed' | 'expected' | 'forecast'; percent: number | null } | null;
  visibility: Visibility;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent' | null;
  necessity: 'must' | 'nice' | null;
  order: number;
  neededBy: Day | null;
  checklist: { id: string; name: string; done: boolean }[];
  remind: boolean;
  isTemplate: boolean;
  notes: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ---------- ledgers/{ledgerId}/changes/{id}

/** What is different for one period, or a stretch of them. Never moves money. */
export interface Change {
  /** `${itemId or basketId}__${slot}__${from}`, so two phones make one record. Plan moves use a random ID.
   *  A plan move with no itemId comes from money not planned yet. */
  id: string;
  /** state: skipped, closed, missed, before_dredda. plan: changed. why: overspend_explained. */
  kind: 'skipped' | 'changed' | 'closed' | 'missed' | 'before_dredda' | 'plan_moved' | 'overspend_explained';
  itemId: string | null;
  basketId: string | null;
  from: Period;
  to: Period; // the same as from for one period
  due: Day | null;
  amount: number | null;
  paidBy: PaidBy[] | null;
  toItemId: string | null;
  toPeriod: Period | null;
  reason: string | null;
  answers: Record<string, unknown> | null;
  entryId: string | null;
  groupId: string | null;
  note: string | null;
  status: 'active' | 'undone';
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ---------- the small ones

export interface Category {
  id: string;
  name: string;
  type: 'Expense' | 'Income' | 'Savings';
  group: string | null;
  notes: string | null;
  visibility: Visibility;
  updatedAt: Timestamp;
}

/** Never changed after it is made, except to take it back. */
export interface Check {
  id: string;
  at: Timestamp;
  from: Day | null;
  to: Day;
  wallets: Record<string, { held: number; dredda: number }>;
  /** Taken back by the person: what it found no longer counts. */
  undoneAt?: Timestamp | null;
  notes: string | null;
}

export interface MonthRecord {
  id: Month;
  status: 'open' | 'closed';
  /** Only once closed. */
  wallets: Record<string, number> | null;
  /** Only once closed: planned, actual and, for debts, savings and investments, the running total at month end. */
  baskets: Record<string, { planned: number; actual: number; total: number | null }> | null;
  snoozed: string[];
  /** Money to move between wallets that was done another way, or left. */
  settled?: { id: string; fromId: string; toId: string; amount: number; how: string }[];
  reviewedAt: Timestamp | null;
  closedAt: Timestamp | null;
}

export interface Rates {
  id: Day;
  rates: Record<string, number>;
  source: string;
}

export interface History {
  id: string;
  /** The record's path inside the ledger, such as 'entries/abc'. */
  recordId: string;
  kind: 'edited' | 'deleted' | 'imported' | 'upgraded';
  before: Record<string, unknown> | null;
  report: Record<string, unknown> | null;
  at: Timestamp;
  by: string;
}
