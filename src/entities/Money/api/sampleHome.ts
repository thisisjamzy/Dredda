// The design's sample month (Ama, Tuesday 15 December 2026), for the
// development preview only (?preview on a page, never in production).

import { balanceOf, billsOf, moneyToMove, paymentsLeft, unaccountedOf, whereItWent, type HomeItem, type HomeWallet } from '../model/home';
import type { RecentRow } from '../model/recent';

const d = (day: number, h = 9, m = 0) => new Date(2026, 11, day, h, m);

export const SAMPLE_WALLETS: (HomeWallet & { currency: string })[] = [
  { id: 'everyday', name: 'Everyday', type: 'Current Account', currency: 'XAF', balance: 332000, locked: 0, frozen: false, notSpendable: false },
  { id: 'mtn', name: 'MTN Mobile Money', type: 'Mobile Money', currency: 'XAF', balance: 45000, locked: 0, frozen: false, notSpendable: false },
  { id: 'cash', name: 'Cash bag', type: 'Cash', currency: 'XAF', balance: 35000, locked: 0, frozen: false, notSpendable: false },
  { id: 'rainy', name: 'Rainy day', type: 'Savings Account', currency: 'XAF', balance: 188000, locked: 0, frozen: false, notSpendable: false },
];

function item(key: string, bucketId: string, bucketName: string, name: string, day: number | null, amount: number, actual: number, accountId: string | null): HomeItem {
  return { key, bucketId, bucketName, name, type: 'Expense', archived: false, closed: false, due: day ? d(day) : null, dueDates: day ? [d(day)] : [], unitAmount: amount, available: amount, actual, accountId };
}

export const SAMPLE_ITEMS: HomeItem[] = [
  item('rent', 'bills', 'Monthly bills', 'Rent', 1, 80000, 80000, 'everyday'),
  item('phone', 'bills', 'Monthly bills', 'Phone', 3, 16000, 16000, 'mtn'),
  item('elec', 'bills', 'Monthly bills', 'Electricity', 18, 12000, 0, 'mtn'),
  item('net', 'bills', 'Monthly bills', 'Internet', 20, 15000, 0, 'mtn'),
  item('water', 'bills', 'Monthly bills', 'Water', 22, 5000, 0, 'cash'),
  item('tv', 'bills', 'Monthly bills', 'TV subscription', 28, 12000, 0, 'mtn'),
  item('fees', 'school', 'School fees', 'School fees', 30, 50000, 18000, 'mtn'),
  item('food', 'food', 'Food', 'Groceries', null, 80000, 62000, 'cash'),
  item('taxi', 'transport', 'Transport', 'Taxi fares', null, 30000, 22000, 'cash'),
];
export const SAMPLE_RECENT: RecentRow[] = [
  { id: 'r1', kind: 'expense', title: 'Groceries', note: 'Tomatoes, rice and oil', basket: 'Food', category: 'Home cooking', plan: 'Planned', wallet: 'Cash bag', toWallet: '', inBasket: true, amount: -6500, date: d(15, 9, 12), href: '/transactions' },
  { id: 'r2', kind: 'expense', title: 'Taxi fares', note: 'Ride to work', basket: 'Transport', category: 'Commute', plan: 'Planned', wallet: 'Cash bag', toWallet: '', inBasket: true, amount: -1000, date: d(15, 7, 45), href: '/transactions' },
  { id: 'r3', kind: 'income', title: 'Shop sales', note: "Monday's takings", basket: 'Shop sales', category: 'Business', plan: null, wallet: 'MTN Mobile Money', toWallet: '', inBasket: true, amount: 45000, date: d(14, 18, 20), href: '/transactions' },
  { id: 'r4', kind: 'expense', title: 'Airtime', note: 'Extra data for a call', basket: 'Monthly bills', category: 'Phone', plan: 'Unplanned', wallet: 'MTN Mobile Money', toWallet: '', inBasket: false, amount: -2000, date: d(14, 12, 5), href: '/transactions' },
  { id: 'r5', kind: 'transfer', title: 'Moved to Everyday', note: 'For the week ahead', basket: 'Transfer', category: 'Between wallets', plan: null, wallet: 'MTN Mobile Money', toWallet: 'Everyday', inBasket: false, amount: -50000, date: d(13, 16, 40), href: '/transactions' },
  { id: 'r6', kind: 'expense', title: 'Eating out', note: 'Lunch with family', basket: 'Food', category: 'Restaurants', plan: 'Unplanned', wallet: 'MTN Mobile Money', toWallet: '', inBasket: false, amount: -8000, date: d(13, 13, 15), href: '/transactions' },
];

export function sampleHome() {
  const payments = paymentsLeft(SAMPLE_ITEMS);
  return {
    loading: false,
    now: d(15, 8, 30),
    name: 'Ama',
    wallets: SAMPLE_WALLETS,
    balance: balanceOf(SAMPLE_WALLETS),
    payments,
    bills: billsOf(payments),
    unaccounted: unaccountedOf(11500),
    move: moneyToMove(SAMPLE_WALLETS, payments),
    spending: whereItWent(SAMPLE_ITEMS, 0),
    items: SAMPLE_ITEMS,
    recent: SAMPLE_RECENT,
  };
}
