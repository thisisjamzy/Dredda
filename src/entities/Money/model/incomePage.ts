// One income in one month (build kit M2.2): what it is planned to pay for,
// every payment made from it, and what is left. The figures are Dreda's
// incomeLedger, so the page, its rows and their totals always agree.
// Pure; tested in test/moneyIncomePage.test.ts.

import { fundingView } from '@/src/core/shared/budget/funding';
import type { MonthBudget } from '@/src/core/shared/budget/monthBudget';
import { incomeLedger } from '@/src/core/viewmodels/plans/incomeLedger';
import { ledgerInputs, type LedgerTransfer, type LedgerTx } from '@/src/core/viewmodels/plans/ledgerInputs';

/** The month's entries as recorded, amounts in the display currency. */
export interface MonthEntries {
  transactions: LedgerTx[];
  transfers: LedgerTransfer[];
}

export interface IncomeUse {
  itemId: string;
  bucketId: string;
  name: string;
  basket: string;
  planned: number;
  spent: number;
  /** Below zero: it took more than planned. */
  left: number;
}

export interface IncomePayment {
  id: string;
  date: Date;
  name: string;
  /** What this income paid of it. */
  amount: number;
  walletId: string;
  /** Pays for something this income was planned for. */
  asPlanned: boolean;
  /** The basket item it pays, when there is one. */
  itemId: string | null;
}

export interface IncomePageView {
  name: string;
  bucketId: string;
  expected: number;
  received: number;
  due: Date | null;
  receipts: { id: string; date: Date; amount: number; walletId: string }[];
  /** Planned in baskets and linked to it, as on the income plan. */
  planned: number;
  notPlanned: number;
  uses: IncomeUse[];
  /** Newest first; they add up to `spent`. */
  payments: IncomePayment[];
  /** Everything paid or moved from it. */
  spent: number;
  spentOffPlan: number;
  /** Received less spent. */
  left: number;
  /** How the month differed from the plan, in words, newest first. */
  changes: string[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Null when nothing is expected or received from it this month. */
export function incomePage(
  lineId: string,
  src: { month: string; now: Date; budget: MonthBudget; entries: MonthEntries; wallets: { id: string; name: string }[]; fmt: (n: number) => string },
): IncomePageView | null {
  const { budget, entries } = src;
  const row = fundingView(budget).rows.find((r) => r.lineId === lineId);
  if (!row) return null;
  const inputs = ledgerInputs(budget, entries.transactions, entries.transfers, (n) => n);
  const line = incomeLedger(src.month, inputs.lines, inputs.items, inputs.transactions, src.wallets, { today: src.now, fmt: src.fmt }).lines.find((l) => l.lineId === lineId);
  if (!line) return null;
  const items = new Map(budget.items.map((i) => [i.itemId, i]));
  const entry = new Map(inputs.transactions.map((t) => [t.id, t]));
  const planned = new Set(line.plannedUses.map((u) => u.itemId));
  const payments = line.payments
    .map((p): IncomePayment => {
      const t = entry.get(p.transactionId)!;
      const item = t.itemId ? items.get(t.itemId) : undefined;
      return { id: t.id, date: t.date, name: t.description?.trim() || item?.name || (t.kind === 'transfer_out' ? 'Transfer' : 'Payment'), amount: p.amount, walletId: t.accountId, asPlanned: Boolean(t.itemId && planned.has(t.itemId)), itemId: t.itemId ?? null };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  const spent = r2(payments.reduce((s, p) => s + p.amount, 0));
  // What is truly left to plan (James, 27 December 2026): each item takes
  // what was planned or what was spent, whichever is more, and spending off
  // the plan takes its share too. 11k in, 5k planned, 7k spent: 4k, not 6k.
  const offPlan = r2(payments.filter((p) => !p.asPlanned).reduce((s, p) => s + p.amount, 0));
  const used = r2(line.plannedUses.reduce((s, u) => s + Math.max(u.planned, u.spent), 0) + offPlan);
  const notPlanned = r2(Math.max(line.expected, line.received) - used);
  return {
    name: row.name,
    bucketId: row.bucketId,
    expected: line.expected,
    received: line.received,
    due: row.due,
    receipts: inputs.transactions
      .filter((t) => t.kind === 'income' && t.itemId === lineId)
      .map((t) => ({ id: t.id, date: t.date, amount: t.amount, walletId: t.accountId }))
      .sort((a, b) => b.date.getTime() - a.date.getTime()),
    planned: row.assigned,
    notPlanned,
    uses: line.plannedUses
      .map((u) => ({ itemId: u.itemId, bucketId: items.get(u.itemId)?.bucketId ?? '', name: u.name, basket: items.get(u.itemId)?.bucketName ?? '', planned: u.planned, spent: u.spent, left: r2(u.planned - u.spent) }))
      .sort((a, b) => b.planned - a.planned || a.name.localeCompare(b.name)),
    payments,
    spent,
    spentOffPlan: offPlan,
    left: line.left,
    changes: [...line.deviations].sort((a, b) => b.at.getTime() - a.at.getTime()).map((d) => d.text),
  };
}
