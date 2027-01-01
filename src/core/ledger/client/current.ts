// The ledger that is open now, for saves: they run from buttons, outside
// React. LedgerProvider keeps it up to date.

import type { Firestore } from 'firebase/firestore';
import type { Book } from '../book';
import { dayFromDate } from '../days';
import { Refused, type LedgerStore } from '../store';
import type { Category, Day, Ledger } from '../types';
import type { PageRecords } from '../view/records';

export interface OpenLedger {
  store: LedgerStore;
  book: Book;
  uid: string;
  ledger: Ledger;
  categories: Category[];
  /** The same records, in the shapes the page models read. */
  records: PageRecords;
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

/** The open ledger, once it is: a page opened straight from a link asks before the records are in. */
export async function ledgerOpened(wait = 20_000): Promise<OpenLedger> {
  for (const end = Date.now() + wait; !open && Date.now() < end; ) await new Promise((done) => setTimeout(done, 100));
  return openLedger();
}

export const todayHere = (): Day => dayFromDate(new Date());
