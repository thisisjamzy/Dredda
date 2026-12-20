// The design's wallets (Ama, Tuesday 15 December 2026), for the development
// preview only (?preview on a page, never in production). A few more MTN
// Mobile Money rows from the four weeks before fill its cash flow; they go
// through the same row builder as live data.

import { ledgerRows, type LedgerTransfer, type LedgerTx } from '../model/ledger';
import { toneOf, type WalletView } from '../model/wallets';
import type { CheckDoc, DuePayment } from '../model/walletDetail';
import { SAMPLE_ITEMS, SAMPLE_WALLETS } from './sampleHome';
import { SAMPLE_NAMES, SAMPLE_TRANSFERS, SAMPLE_TXS } from './sampleLedger';

const at = (month: number, day: number, h: number, m: number) => new Date(2026, month, day, h, m);
const NOV = 10;
const DEC = 11;

const SHORT: Record<string, string> = { everyday: 'EVD', mtn: 'MTN', cash: 'CSH', rainy: 'RNY' };
const USE: Record<string, string> = { everyday: 'Everyday spending', mtn: 'Bills', cash: 'Everyday spending', rainy: 'Savings' };
const STARTED: Record<string, number> = { everyday: 120000, mtn: 5000, cash: 10000, rainy: 100000 };

export const SAMPLE_WALLET_VIEWS: WalletView[] = SAMPLE_WALLETS.map((w) => ({
  id: w.id,
  name: w.name,
  shortName: SHORT[w.id],
  type: w.type,
  use: USE[w.id],
  balance: w.balance,
  locked: w.locked,
  blocked: false,
  frozen: false,
  tone: toneOf(w.type),
  startingBalance: STARTED[w.id],
  createdAt: new Date(2026, 0, 12),
}));

const tx = (id: string, type: string, day: Date, amount: number, categoryId: string, description: string, link: [string, string] | null): LedgerTx => ({
  id,
  type,
  direction: type === 'Income' ? 'Inflow' : 'Outflow',
  description,
  accountId: 'mtn',
  categoryId,
  amount,
  date: day,
  bucketItem: link ? { bucketId: link[0], itemId: link[1] } : null,
});

const MORE_TXS: LedgerTx[] = [
  tx('w-sales-20', 'Income', at(NOV, 20, 18, 0), 40000, 'business', 'Weekend takings', ['shop', 'sales']),
  tx('w-taxi-21', 'Expense', at(NOV, 21, 8, 0), 4000, 'commute', 'Taxis this week', ['transport', 'taxi']),
  tx('w-eat-24', 'Expense', at(NOV, 24, 13, 0), 6000, 'restaurants', 'Lunch out', null),
  tx('w-data-25', 'Expense', at(NOV, 25, 19, 0), 3000, 'phone', 'Weekly bundle', ['bills', 'data']),
  tx('w-cust-27', 'Income', at(NOV, 27, 11, 0), 30000, 'business', 'Three dresses', ['shop', 'customer']),
  tx('w-groc-28', 'Expense', at(NOV, 28, 17, 0), 9000, 'cooking', 'Market', ['food', 'groceries']),
  tx('w-phone-3', 'Expense', at(DEC, 3, 9, 0), 16000, 'phone', 'Phone plan', ['bills', 'data']),
  tx('w-air-6', 'Expense', at(DEC, 6, 12, 0), 1500, 'phone', 'Airtime', null),
  tx('w-groc-7', 'Expense', at(DEC, 7, 17, 30), 7000, 'cooking', 'Market', ['food', 'groceries']),
];

const MORE_TRANSFERS: LedgerTransfer[] = [
  { id: 'w-move-2', description: 'For the bills', notes: '', fromAccountId: 'everyday', toAccountId: 'mtn', amount: 40000, date: at(DEC, 2, 10, 0) },
];

export function sampleWalletRows() {
  return ledgerRows([...SAMPLE_TXS, ...MORE_TXS], [...SAMPLE_TRANSFERS, ...MORE_TRANSFERS], SAMPLE_NAMES);
}

/** This month's unpaid payments from each wallet. */
export function samplePayments(walletId: string): DuePayment[] {
  return SAMPLE_ITEMS.filter((i) => i.accountId === walletId && i.due && i.available - i.actual > 0.5).map((i) => ({
    key: i.key,
    bucketId: i.bucketId,
    name: i.name,
    basket: i.bucketName,
    due: i.due,
    amount: i.available - i.actual,
  }));
}

/** One count of MTN Mobile Money that came up 6 500 short. As in Dreda,
 *  the count set the wallet to what was counted; the gap is not explained. */
export const SAMPLE_CHECKS: CheckDoc[] = [
  {
    performedAt: at(DEC, 15, 9, 30),
    reportedBalances: { mtn: 45000 },
    ledgerBalancesAtTime: { mtn: 51500 },
    adjustments: {},
    windowFrom: at(DEC, 1, 0, 0),
    windowTo: at(DEC, 15, 9, 30),
  },
];
