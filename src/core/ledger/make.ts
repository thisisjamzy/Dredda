// Makes each record with every field filled, so none is saved half empty.
// The caller gives what it knows; the rest is the plain default. Pure: the
// ID, the person and the time come from the caller.

import type { Timestamp } from 'firebase/firestore';
import { monthOf } from './days';
import type { Basket, BasketType, Category, Change, Day, Direction, Entry, EntryType, Item, Ledger, Period, Wallet } from './types';

/** Centimes are kept: some wallets hold them, whatever the currency. */
export const round = (n: number): number => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;

export interface Stamp {
  by: string;
  now: Timestamp;
}

type Given<T, K extends keyof T> = Pick<T, K> & Partial<T>;

export function makeLedger(g: Given<Ledger, 'id' | 'name' | 'homeCurrency' | 'timeZone'> & { ownerName: string }, s: Stamp): Ledger {
  const { ownerName, ...rest } = g;
  return {
    kind: 'personal',
    cushion: null,
    members: { [s.by]: { role: 'owner', name: ownerName } },
    memberIds: [s.by],
    status: 'active',
    batchId: null,
    createdBy: s.by,
    createdAt: s.now,
    ...rest,
  };
}

/** Starts at 0: money in it comes with an 'opening' entry. */
export function makeWallet(g: Given<Wallet, 'id' | 'name' | 'type' | 'currency'>, s: Stamp): Wallet {
  return {
    shortName: null,
    balance: 0,
    lastEntryId: null,
    blocked: false,
    visibility: 'visible',
    use: null,
    colour: null,
    notes: null,
    holderId: null,
    createdAt: s.now,
    updatedAt: s.now,
    ...g,
  };
}

export function makeEntry(g: Given<Entry, 'id' | 'day' | 'amount'> & { type: EntryType }, s: Stamp): Entry {
  const e: Entry = {
    at: s.now,
    month: monthOf(g.day),
    fromWalletId: null,
    toWalletId: null,
    walletIds: [],
    toAmount: null,
    fee: 0,
    forItemId: null,
    forPeriods: [],
    forAmount: null,
    sourceItemId: null,
    sourcePeriods: [],
    sourceHow: null,
    refund: false,
    categoryId: null,
    description: '',
    unplannedWhy: null,
    incomeKind: null,
    interest: null,
    reason: null,
    checkId: null,
    explainsIds: [],
    rateToBase: null,
    rateSource: null,
    groupId: null,
    pairId: null,
    batchId: null,
    importId: null,
    status: 'active',
    version: 1,
    createdBy: s.by,
    createdAt: s.now,
    updatedBy: s.by,
    updatedAt: s.now,
    ...g,
  };
  return settle(e);
}

/** What follows from the other fields: the wallet list and the rounding. Run after every edit too. */
export function settle(e: Entry): Entry {
  return {
    ...e,
    amount: round(e.amount),
    toAmount: e.toAmount == null ? null : round(e.toAmount),
    forAmount: e.forAmount == null ? null : round(e.forAmount),
    fee: round(e.fee),
    interest: e.interest == null ? null : round(e.interest),
    walletIds: [...new Set([e.fromWalletId, e.toWalletId].filter((w): w is string => Boolean(w)))],
  };
}

/** The group a type needs is filled; the others stay null. */
export function makeBasket(g: Given<Basket, 'id' | 'name' | 'currency'> & { type: BasketType }, s: Stamp): Basket {
  return {
    description: null,
    insideId: null,
    visibility: 'visible',
    status: 'active',
    repeat: [],
    startsOn: null,
    endsOn: null,
    target: null,
    fixed: null,
    defaults: { categoryId: null, walletId: null, sourceItemId: null },
    notes: null,
    debt: g.type === 'debt' ? { direction: 'owe', toYourself: false, with: null, interest: null, priority: null, confidence: null } : null,
    investment: g.type === 'investment' ? { runBy: null, capitalBackOn: null, closed: null } : null,
    savings: g.type === 'savings' ? { how: 'whenever', floor: null, share: null } : null,
    income: null,
    createdAt: s.now,
    updatedAt: s.now,
    ...g,
  };
}

/** From before any record: for amounts and behaviour that always held. */
export const ALWAYS: Day = '0001-01-01';

export function makeItem(g: Given<Item, 'id' | 'basketId' | 'name'> & { direction: Direction }, s: Stamp): Item {
  return {
    description: null,
    behaviour: [{ from: ALWAYS, is: 'at_once' }],
    spendDays: null,
    amounts: [],
    currency: null,
    repeat: null,
    dueDate: null,
    categoryId: null,
    fromWalletId: null,
    toWalletId: null,
    fee: null,
    paidBy: [],
    incomeKind: null,
    certainty: null,
    visibility: 'visible',
    priority: null,
    necessity: null,
    order: 0,
    neededBy: null,
    checklist: [],
    remind: false,
    isTemplate: false,
    notes: null,
    createdAt: s.now,
    updatedAt: s.now,
    ...g,
  };
}

const SLOT: Record<Change['kind'], string> = {
  skipped: 'state',
  closed: 'state',
  missed: 'state',
  before_dredda: 'state',
  changed: 'plan',
  overspend_explained: 'why',
  plan_moved: 'move',
};

/** The same change made on two phones is one record. A plan move has a random ID: there can be several. */
export const changeId = (kind: Exclude<Change['kind'], 'plan_moved'>, about: string, from: Period): string => `${about}__${SLOT[kind]}__${from}`;

export function makeChange(g: Given<Change, 'kind' | 'from'>, s: Stamp): Change {
  const about = g.itemId ?? g.basketId ?? (g.kind === 'plan_moved' ? g.toItemId : null);
  if (!about) throw new Error('A change is about an item or a basket.');
  if (g.kind === 'plan_moved' && !g.id) throw new Error('A plan move needs its own ID.');
  return {
    id: g.kind === 'plan_moved' ? g.id! : changeId(g.kind, about, g.from),
    itemId: null,
    basketId: null,
    to: g.from,
    due: null,
    amount: null,
    paidBy: null,
    toItemId: null,
    toPeriod: null,
    reason: null,
    answers: null,
    entryId: null,
    groupId: null,
    note: null,
    status: 'active',
    createdBy: s.by,
    createdAt: s.now,
    updatedAt: s.now,
    ...g,
  };
}

export function makeCategory(g: Given<Category, 'id' | 'name' | 'type'>, s: Stamp): Category {
  return { group: null, notes: null, visibility: 'visible', updatedAt: s.now, ...g };
}
