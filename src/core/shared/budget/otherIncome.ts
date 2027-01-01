// Income that is not an Income basket item, in the month budget (James,
// 21 and 22 December 2026):
//
//   - a loan: its money is income in the month it arrives, and only then.
//     It is planned like any income (items link to `debt:<id>`), and what it
//     brought is what it was expected to bring. A loan still expected is a
//     forecast and is never here;
//   - an investment's returns: they join the month once something is planned
//     from them (an item linked to `investment:<id>`). Until then the Income
//     page shows them on their own, outside the total.
//
// Both become Income items the way income lines do (incomeLineItems.ts), so
// every page built on the month budget reads them alike. Pure; tested in
// test/otherIncome.test.ts.

import { DEBT_KEY_PREFIX } from './funding';
import type { MonthTotals } from './monthTotals';
import { withIncomeLines, type LineReceipt } from './incomeLineItems';
import type { MonthBudget } from './monthBudget';
import type { ReturnDay, ReturnEvery } from './investmentReturns';
import type { IncomeLineView } from '@/src/core/viewmodels/incomeLines';

export const INVESTMENT_KEY_PREFIX = 'investment:';
export const investmentLineKey = (id: string) => `${INVESTMENT_KEY_PREFIX}${id}`;
export const investmentIdOfKey = (key: string): string | null => (key.startsWith(INVESTMENT_KEY_PREFIX) ? key.slice(INVESTMENT_KEY_PREFIX.length) : null);

/** Where these items sit: no basket holds them. */
export const OTHER_INCOME_BASKET = 'income-lines';

/** A month's income entry, its amount in the display currency. */
export interface OtherIncomeTx {
  id: string;
  type: string;
  direction: 'Inflow' | 'Outflow';
  amount: number;
  date: Date;
  accountId: string;
  description?: string;
  incomeSubtype?: string | null;
  linkedDebtId?: string | null;
  debtPart?: string | null;
  linkedInvestmentId?: string | null;
  investmentPart?: string | null;
}

export interface MonthReturns {
  id: string;
  name: string;
  every: ReturnEvery;
  walletId: string | null;
  days: ReturnDay[];
}

const CADENCE: Record<ReturnEvery, string> = { day: 'Daily', weekday: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' };
const r2 = (n: number) => Math.round(n * 100) / 100;

const line = (id: string, name: string, month: string, amount: number, extra: Partial<IncomeLineView>): IncomeLineView => ({
  id,
  name,
  kind: 'other',
  mode: 'lump_sum',
  amount,
  trickleEvery: null,
  trickleAmount: null,
  cadence: 'Once',
  expectedOn: null,
  walletId: null,
  currency: null,
  linkedExpenseId: null,
  legacy: false,
  legacyBucketId: null,
  archived: false,
  monthOverrides: { [month]: { amount } },
  ...extra,
});

/** The budget with the month's loans, and the investments something is planned
 *  from. `show` also adds one investment nothing is planned from yet, for its
 *  own page only: the month's total never counts it. */
export function withOtherIncome(budget: MonthBudget, transactions: OtherIncomeTx[], investments: MonthReturns[], show: string | null = null): MonthBudget {
  // An entry an income already has (its basket item, or a line) stays there.
  const taken = new Set(budget.items.filter((i) => i.type === 'Income').flatMap((i) => i.transactionIds));
  const income = transactions.filter((t) => t.type === 'Income' && t.direction === 'Inflow' && !taken.has(t.id) && t.debtPart !== 'back');
  const lines: IncomeLineView[] = [];
  const receipts: LineReceipt[] = [];

  const loans = new Map<string, OtherIncomeTx[]>();
  for (const t of income) if (t.incomeSubtype === 'debt_financing' && t.linkedDebtId) loans.set(t.linkedDebtId, [...(loans.get(t.linkedDebtId) ?? []), t]);
  for (const [debtId, list] of loans) {
    const id = `${DEBT_KEY_PREFIX}${debtId}`;
    const first = [...list].sort((a, b) => a.date.getTime() - b.date.getTime())[0];
    lines.push(line(id, first.description?.trim() || 'Loan', budget.month, r2(list.reduce((s, t) => s + t.amount, 0)), { borrowed: true, dueDates: [first.date], walletId: first.accountId }));
    receipts.push(...list.map((t) => ({ lineId: id, transactionId: t.id, amount: t.amount })));
  }

  const planned = new Set(budget.items.flatMap((i) => i.funding.map((f) => f.lineId)));
  for (const v of investments) {
    const id = investmentLineKey(v.id);
    if (!planned.has(id) && id !== show) continue;
    const back = income.filter((t) => t.linkedInvestmentId === v.id && t.investmentPart === 'return');
    lines.push(line(id, v.name, budget.month, r2(v.days.reduce((s, d) => s + d.amount, 0)), { cadence: CADENCE[v.every], dueDates: v.days.map((d) => d.date), walletId: v.walletId }));
    receipts.push(...back.map((t) => ({ lineId: id, transactionId: t.id, amount: t.amount })));
  }
  return lines.length ? withIncomeLines(budget, lines, receipts) : budget;
}

/** The totals without what waits for money that might come in: an item a
 *  forecast would pay for is no part of the month's plan until the money is
 *  here. What was already paid on it is real, so that part stays counted. */
export function withoutWaiting(totals: MonthTotals, budget: Pick<MonthBudget, 'items'>, forecasts: ReadonlySet<string>): MonthTotals {
  if (!forecasts.size) return totals;
  const waits = (type: 'Expense' | 'Savings') =>
    r2(
      budget.items
        .filter((i) => i.type === type && !i.archived)
        .reduce((s, i) => s + Math.min(i.funding.filter((f) => forecasts.has(f.lineId)).reduce((n, f) => n + f.amount, 0), Math.max(0, i.planned - i.actual)), 0),
    );
  const spend = waits('Expense');
  const save = waits('Savings');
  if (!spend && !save) return totals;
  const savings = r2(totals.savings.planned - save);
  return {
    ...totals,
    expenses: { ...totals.expenses, planned: r2(totals.expenses.planned - spend), left: r2(totals.expenses.left - spend) },
    savings: { ...totals.savings, planned: savings, left: r2(Math.max(0, savings - totals.savings.saved)) },
    leftToPlan: r2(totals.leftToPlan + spend + save),
  };
}
