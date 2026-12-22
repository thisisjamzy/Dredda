// The design's sample choices for New entry (?preview, development only).

import type { EntryItem, EntryLookups } from '../model/entry';
import { SAMPLE_DEBTS } from './sampleDebts';
import { SAMPLE_INVESTMENTS } from './sampleInvestments';
import { investmentChoices } from '../model/investments';
import { SAMPLE_WALLET_VIEWS } from './sampleWallets';
import { countsAsSavings } from '../model/wallets';

const item = (itemId: string, bucketId: string, bucketName: string, name: string, type: EntryItem['type'], categoryName: string, left: number, accountId: string | null, planned = left, dueDay: number | null = null): EntryItem => ({
  key: `${itemId}@2026-12`,
  itemId,
  bucketId,
  bucketName,
  name,
  type,
  categoryId: `cat-${categoryName.toLowerCase()}`,
  categoryName,
  left,
  accountId,
  planned,
  due: dueDay ? new Date(2026, 11, dueDay) : null,
});

export const SAMPLE_ENTRY_LOOKUPS: EntryLookups = {
  wallets: SAMPLE_WALLET_VIEWS.map((w) => ({ id: w.id, name: w.name, balance: w.balance, savings: countsAsSavings(w), frozen: w.frozen })),
  items: [
    item('elec', 'bills', 'Monthly bills', 'Electricity', 'Expense', 'Bills', 12000, 'mtn', 12000, 18),
    item('net', 'bills', 'Monthly bills', 'Internet', 'Expense', 'Bills', 15000, 'mtn', 15000, 20),
    item('water', 'bills', 'Monthly bills', 'Water', 'Expense', 'Bills', 5000, 'cash', 5000, 22),
    item('tv', 'bills', 'Monthly bills', 'TV subscription', 'Expense', 'Bills', 12000, 'mtn', 12000, 28),
    item('rent', 'bills', 'Monthly bills', 'Rent', 'Expense', 'Bills', 0, 'everyday', 80000, 1),
    item('groceries', 'food', 'Food', 'Groceries', 'Expense', 'Food', 23000, 'everyday', 80000),
    item('market', 'food', 'Food', 'Market', 'Expense', 'Food', 18000, 'cash', 30000),
    item('fees', 'school', 'School', 'School fees', 'Expense', 'School', 32000, 'mtn', 50000, 30),
    item('taxi', 'transport', 'Transport', 'Taxi fares', 'Expense', 'Transport', 8000, 'cash', 30000),
    item('monday', 'shop', 'Shop sales', "Monday's takings", 'Income', 'Business', 45000, 'mtn'),
    item('customers', 'shop', 'Shop sales', 'Customer payments', 'Income', 'Business', 60000, 'everyday'),
  ],
  categories: [
    { id: 'cat-eating', name: 'Eating out', type: 'Expense' },
    { id: 'cat-phone', name: 'Phone and internet', type: 'Expense' },
    { id: 'cat-gifts', name: 'Gifts', type: 'Expense' },
    { id: 'cat-health', name: 'Health', type: 'Expense' },
    { id: 'cat-business', name: 'Business', type: 'Income' },
    { id: 'cat-gift-in', name: 'Gifts received', type: 'Income' },
  ],
  goals: [
    { id: 'roof', name: 'Roof repair' },
    { id: 'school-next', name: 'Next school year' },
  ],
  // In so far this month: Shop sales into MTN Mobile Money, Rent from tenant in cash.
  incomes: [
    { lineId: 'takings', name: 'Shop sales', receipts: [{ walletId: 'mtn', amount: 90000, date: new Date(2026, 11, 14) }], planned: 60000 },
    { lineId: 'tenant-rent', name: 'Rent from tenant', receipts: [{ walletId: 'cash', amount: 40000, date: new Date(2026, 11, 5) }], planned: 20000 },
  ],
  incomeSpent: {},
  investments: investmentChoices(SAMPLE_INVESTMENTS, new Date(2026, 11, 15, 9, 12)),
  // December's unplanned spending in the Budget sample: 26 000, 4 000 of it an emergency.
  unplanned: { total: 26000, emergency: 4000 },
  debts: SAMPLE_DEBTS.map((d) => ({ id: d.id, name: d.name, lender: d.lender, balance: d.balance, side: d.side })),
};
