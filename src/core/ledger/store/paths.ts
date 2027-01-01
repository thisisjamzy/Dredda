// Where the ledger's records live. Only this folder may use these: every
// write goes through the store (ESLint checks it).

import { collection, doc, type CollectionReference, type DocumentReference, type Firestore } from 'firebase/firestore';
import type { Basket, Category, Change, Check, Entry, History, Item, Ledger, MonthRecord, Rates, Wallet } from '../types';

export interface Records {
  wallets: Wallet;
  entries: Entry;
  baskets: Basket;
  items: Item;
  changes: Change;
  categories: Category;
  checks: Check;
  months: MonthRecord;
  rates: Rates;
  history: History;
}
export type Kind = keyof Records;

export const ledgerRef = (db: Firestore, ledgerId: string) => doc(db, 'ledgers', ledgerId) as DocumentReference<Ledger>;
export const ledgersRef = (db: Firestore) => collection(db, 'ledgers') as CollectionReference<Ledger>;
export const listRef = <K extends Kind>(db: Firestore, ledgerId: string, kind: K) => collection(db, 'ledgers', ledgerId, kind) as CollectionReference<Records[K]>;
export const recordRef = <K extends Kind>(db: Firestore, ledgerId: string, kind: K, id: string) => doc(db, 'ledgers', ledgerId, kind, id) as DocumentReference<Records[K]>;
export const personRef = (db: Firestore, uid: string) => doc(db, 'users', uid);
