// The design's debts (Ama, Tuesday 15 December 2026), for the development
// preview only (?preview on a page, never in production).

import type { DebtRepayment, DebtSource } from '../model/debts';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const paid = (id: string, date: Date, amount: number, walletId: string | null): DebtRepayment => ({ id, date, amount, walletId, note: '', createdAt: null });

const base = { status: 'active' as const, archived: false, terms: null, plan: null, planWalletId: null, scheduled: [], notes: '', settled: null, paidOffAt: null, expected: null };

export const SAMPLE_DEBTS: DebtSource[] = [
  {
    ...base,
    id: 'machine',
    name: 'Sewing machine',
    lender: 'Aunty Grace',
    side: 'owe',
    walletId: null,
    principal: 45000,
    balance: 25000,
    repaid: 20000,
    startDate: at(2026, 10, 3),
    plan: { amount: 5000, interval: 'biweekly', nextPaymentDate: at(2026, 12, 12), isActive: true, nextOverride: null },
    planWalletId: 'cash',
    notes: 'For the shop',
    repayments: [paid('m1', at(2026, 10, 17), 5000, 'cash'), paid('m2', at(2026, 10, 31), 5000, 'cash'), paid('m3', at(2026, 11, 14), 5000, 'cash'), paid('m4', at(2026, 11, 28), 5000, 'cash')],
  },
  {
    ...base,
    id: 'shop',
    name: 'Shop credit',
    lender: 'Mama Ngozi',
    side: 'owed',
    walletId: null,
    principal: 8000,
    balance: 8000,
    repaid: 0,
    startDate: at(2026, 12, 5),
    scheduled: [{ id: 's1', date: at(2026, 12, 31), amountMode: 'everything', amount: null, recorded: false, walletId: null, note: '' }],
    repayments: [],
  },
  {
    ...base,
    id: 'emmanuel',
    name: 'Loan to Emmanuel',
    lender: 'Emmanuel',
    side: 'owed',
    walletId: 'everyday',
    principal: 20000,
    balance: 15000,
    repaid: 5000,
    startDate: at(2026, 11, 3),
    plan: { amount: 5000, interval: 'monthly', nextPaymentDate: at(2027, 1, 3), isActive: true, nextOverride: null },
    planWalletId: 'everyday',
    repayments: [paid('e1', at(2026, 12, 3), 5000, 'everyday')],
  },
  {
    ...base,
    id: 'fees-loan',
    name: 'School fees loan',
    lender: 'Limbe Credit Union',
    side: 'owe',
    walletId: 'everyday',
    principal: 100000,
    balance: 40000,
    repaid: 64800,
    startDate: at(2026, 9, 15),
    terms: { rate: 2, ratePeriod: 'month', method: 'simple', compounding: null, startDate: at(2026, 9, 15) },
    // The lender's own list: the same off the loan each time, plus the month's interest.
    scheduled: [
      { id: 'f4', date: at(2027, 1, 15), amountMode: 'set', amount: 20800, recorded: false, walletId: 'everyday', note: '' },
      { id: 'f5', date: at(2027, 2, 15), amountMode: 'set', amount: 20400, recorded: false, walletId: 'everyday', note: '' },
    ],
    notes: 'School fees for the first term',
    repayments: [paid('f1', at(2026, 10, 15), 22000, 'everyday'), paid('f2', at(2026, 11, 15), 21600, 'everyday'), paid('f3', at(2026, 12, 15), 21200, 'everyday')],
  },
];

/** The loan the design plans before it arrives. Kept apart: it is not a debt yet, so the Debts pages' figures leave it out. */
export const SAMPLE_PLANNED_LOAN: DebtSource = {
  ...base,
  id: 'njangi',
  name: 'Loan from Njangi group',
  lender: 'Njangi group',
  side: 'owe',
  status: 'planned',
  walletId: null,
  principal: 0,
  balance: 0,
  repaid: 0,
  startDate: at(2027, 1, 8),
  repayments: [],
  expected: {
    amount: 150000,
    date: at(2027, 1, 8),
    walletId: 'everyday',
    confirmed: false,
    confidence: 'likely',
    repayments: [2, 3, 4, 5, 6].map((m) => ({ date: at(2027, m, 8), amount: 30000 })),
  },
};
