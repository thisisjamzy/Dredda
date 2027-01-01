// The ledger that is open now, for saves: they run from buttons, outside
// React. LedgerProvider keeps it up to date.

import type { Firestore } from 'firebase/firestore';
import type { Book } from '../book';
import { dayFromDate } from '../days';
import { Refused, type LedgerStore } from '../store';
import type { Category, Day, Ledger } from '../types';

export interface OpenLedger {
  store: LedgerStore;
  book: Book;
  uid: string;
  ledger: Ledger;
  categories: Category[];
  db: Firestore;
}

let open: OpenLedger | null = null;
export const setOpenLedger = (l: OpenLedger | null) => {
  open = l;
};

export function openLedger(): OpenLedger {
  if (!open) throw new Refused('Your records are still loading. Try again in a moment.');
  return open;
}

export const todayHere = (): Day => dayFromDate(new Date());
