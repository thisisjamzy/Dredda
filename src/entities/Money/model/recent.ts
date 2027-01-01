// Home's recent transactions: the newest rows of the Transactions list
// (ledger.ts), transactions and transfers together. Pure.

import { ledgerRows, type LedgerNames, type LedgerTransfer, type LedgerTx } from './ledger';

export type { DebtPart } from '@/src/core/shared/firestore/types';
import type { DebtPart } from '@/src/core/shared/firestore/types';

export type EntryKind = 'expense' | 'income' | 'savings' | 'transfer';

export interface RecentRow {
  id: string;
  kind: EntryKind;
  /** The basket item, else the category, else the description. */
  title: string;
  note: string;
  basket: string;
  category: string;
  /** Planned or Unplanned for expenses; nothing for the rest. */
  plan: 'Planned' | 'Unplanned' | null;
  wallet: string;
  /** Transfers: the wallet it went to; empty for the rest. */
  toWallet: string;
  /** Linked to a basket item: planned spending, expected income. */
  inBasket: boolean;
  /** An entry of a debt. It says so instead of Planned or Not planned. */
  debt?: DebtPart | null;
  /** A not planned expense marked an emergency (build brief B2). */
  emergency?: boolean;
  /** Signed: money in is positive. Display currency. */
  amount: number;
  date: Date;
  href: string;
}

export function recentRows(txs: LedgerTx[], transfers: LedgerTransfer[], names: LedgerNames, count = 6): RecentRow[] {
  return ledgerRows(txs, transfers, names).slice(0, count);
}
