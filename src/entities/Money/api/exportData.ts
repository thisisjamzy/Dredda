// Export data: what each part of the export holds, from the open ledger.
// Transactions go through the ledger the
// Transactions page shows (ledgerTxOf, ledgerRows); budgets through
// monthBudgetFrom, as the Budget page builds them.

import { ledgerOpened } from '@/src/core/ledger/client';
import { checksOf } from '@/src/core/ledger/store';
import { checkRecords, type PageRecords } from '@/src/core/ledger/view/records';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { toDisplay, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { countsInFigures } from '@/src/core/shared/firestore/types';
import { monthBudgetFrom } from '@/src/core/shared/hooks/useMonthBudget';
import { DEFAULT_TIME_ZONE } from '@/src/core/viewmodels/transactionTime';
import { repeatsOf } from '../model/archivedBaskets';
import { checkSummary, type CheckSummary } from '../model/balanceChecks';
import {
  basketsTable,
  budgetsTable,
  monthsIn,
  rangeWindow,
  transactionsTable,
  transfersTable,
  unaccountedTable,
  walletsTable,
  type ExportBasket,
  type ExportBudgetLine,
  type ExportRange,
  type ExportSet,
  type Table,
} from '../model/exportData';
import { ledgerRows, type LedgerNames, type LedgerRow, type LedgerTx } from '../model/ledger';
import { SAMPLE_STORED_CHECKS } from './sampleChecks';
import { SAMPLE_BASKET_CATEGORIES, SAMPLE_BASKET_ITEMS, SAMPLE_BASKETS } from './sampleBaskets';
import { sampleMonthBudget } from './sampleBudget';
import { SAMPLE_WALLETS } from './sampleHome';
import { SAMPLE_NAMES, sampleLedger } from './sampleLedger';
import { ledgerTransferOf, ledgerTxOf } from './useLedger';

type MonthBudget = ReturnType<typeof monthBudgetFrom>;

export interface ExportCounts {
  transactions: number;
  baskets: number;
  items: number;
  wallets: number;
  months: number;
  checks: number;
}

export interface ExportResult {
  tables: Table[];
  /** For the PDF: the ledger rows, and each month's budget. */
  ledger: LedgerRow[];
  budgets: { month: string; budget: MonthBudget }[];
}

const SAMPLE_NOW = new Date(2026, 11, 15, 10);
const SAMPLE_FIRST = new Date(2026, 0, 1);
const inWindow = (d: Date, w: { from: Date; to: Date } | null) => !w || (d >= w.from && d <= w.to);

/** The open ledger's records, and its balance checks. */
async function everything() {
  const l = await ledgerOpened();
  return { r: l.records, checks: checkRecords(await checksOf(l.db, l.ledger.id), '') };
}
const first = (r: PageRecords): Date | null => r.transactions.reduce<Date | null>((at, t) => (!at || t.date.toDate() < at ? t.date.toDate() : at), null);

/** How much each part holds, for the list of what to export. */
export async function exportCounts(uid: string | null, range: ExportRange, now: Date): Promise<ExportCounts> {
  const w = rangeWindow(range, uid ? now : SAMPLE_NOW);
  if (!uid) {
    return {
      transactions: sampleLedger().filter((r) => inWindow(r.date, w)).length,
      baskets: SAMPLE_BASKETS.length,
      items: Object.values(SAMPLE_BASKET_ITEMS).flat().length,
      wallets: SAMPLE_WALLETS.length,
      months: monthsIn(range, SAMPLE_NOW, SAMPLE_FIRST).length,
      checks: SAMPLE_STORED_CHECKS.filter((c) => inWindow(c.performedAt, w)).length,
    };
  }
  const { r, checks } = await everything();
  return {
    transactions: [...r.transactions, ...r.transfers].filter((t) => inWindow(t.date.toDate(), w)).length,
    baskets: r.buckets.length,
    items: r.buckets.reduce((n, b) => n + (r.itemsByBucket[b.id]?.length ?? 0), 0),
    wallets: r.accounts.length,
    months: monthsIn(range, now, first(r)).length,
    checks: checks.filter((c) => inWindow(c.performedAt.toDate(), w)).length,
  };
}

const budgetLines = (budgets: { month: string; budget: MonthBudget }[]): ExportBudgetLine[] =>
  budgets.flatMap(({ month, budget }) =>
    budget.buckets.flatMap((g) => g.items.filter((i) => i.available > 0.5 || i.actual > 0.5).map((i) => ({ month, basket: g.name, item: i.name, type: i.type, planned: i.available, done: i.actual }))),
  );

const checksTable = (checks: CheckSummary[], name: (id: string) => string, timeZone: string) =>
  unaccountedTable(checks.map((c) => ({ date: c.date, wallets: c.wallets, out: c.out, in: c.in, changes: Object.entries(c.changes).map(([id, change]) => ({ wallet: name(id), change })) })), timeZone);

function tablesOf(sets: ExportSet[], parts: { ledger: LedgerRow[]; baskets: ExportBasket[]; wallets: Parameters<typeof walletsTable>[0]; budgets: { month: string; budget: MonthBudget }[]; checks: CheckSummary[]; walletName: (id: string) => string; timeZone: string }): Table[] {
  const out: Table[] = [];
  for (const s of sets) {
    if (s === 'transactions') {
      out.push(transactionsTable(parts.ledger, parts.timeZone));
      const moves = transfersTable(parts.ledger, parts.timeZone);
      if (moves.rows.length) out.push(moves);
    }
    if (s === 'baskets') out.push(basketsTable(parts.baskets));
    if (s === 'wallets') out.push(walletsTable(parts.wallets));
    if (s === 'budgets') out.push(budgetsTable(budgetLines(parts.budgets)));
    if (s === 'unaccounted') out.push(checksTable(parts.checks, parts.walletName, parts.timeZone));
  }
  return out;
}

function sampleExport(sets: ExportSet[], range: ExportRange): ExportResult {
  const w = rangeWindow(range, SAMPLE_NOW);
  const ledger = sampleLedger().filter((r) => inWindow(r.date, w));
  const budgets = sets.includes('budgets') ? monthsIn(range, SAMPLE_NOW, SAMPLE_FIRST).map((month) => ({ month, budget: sampleMonthBudget(month) as MonthBudget })) : [];
  const baskets: ExportBasket[] = SAMPLE_BASKETS.map((b) => ({
    name: b.name,
    type: b.type ?? 'Expense',
    repeats: b.cadence === 'Once' ? 'One time' : 'Every month',
    archived: b.archived,
    items: (SAMPLE_BASKET_ITEMS[b.id] ?? []).map((i) => ({ name: i.name, amount: i.amount, category: SAMPLE_BASKET_CATEGORIES[i.categoryId ?? ''] ?? '', done: Boolean(i.completed) })),
  }));
  const walletName = (id: string) => SAMPLE_WALLETS.find((x) => x.id === id)?.name ?? SAMPLE_NAMES.wallet(id);
  return {
    ledger,
    budgets,
    tables: tablesOf(sets, {
      timeZone: DEFAULT_TIME_ZONE,
      ledger,
      baskets,
      wallets: SAMPLE_WALLETS.map((x) => ({ name: x.name, type: x.type, currency: x.currency, balance: x.balance, archived: false })),
      budgets,
      checks: SAMPLE_STORED_CHECKS.filter((c) => inWindow(c.performedAt, w)).map(checkSummary),
      walletName,
    }),
  };
}

/** Everything the chosen parts hold for the range. Null uid: the sample. */
export async function loadExport(uid: string | null, sets: ExportSet[], range: ExportRange, now: Date, ctx: CurrencyContext | null, names: LedgerNames, timeZone: string = DEFAULT_TIME_ZONE): Promise<ExportResult> {
  if (!uid || !ctx) return sampleExport(sets, range);
  const want = (s: ExportSet) => sets.includes(s);
  const w = rangeWindow(range, now);
  const needLedger = want('transactions');
  const { r, checks: allChecks } = await everything();
  const months = want('budgets') ? monthsIn(range, now, first(r)) : [];
  const { transactions: txs, transfers: trs, buckets, itemsByBucket, accounts, categories, allocations, justifications, incomeLines, investments } = r;
  const linkedEver = txs.filter((t) => t.bucketItem);
  const invested = txs.filter((t) => t.linkedInvestmentId);
  const checks = allChecks.filter((c) => inWindow(c.performedAt.toDate(), w));

  const ledger = needLedger
    ? ledgerRows(
        txs.filter((t) => inWindow(t.date.toDate(), w)).map(ledgerTxOf).filter((t): t is LedgerTx => t !== null),
        trs.filter((t) => inWindow(t.date.toDate(), w)).map(ledgerTransferOf),
        names,
      )
    : [];
  const counted = txs.filter(countsInFigures);
  const budgets = months.map((month) => ({
    month,
    budget: monthBudgetFrom({
      month,
      buckets,
      itemsByBucket,
      transactions: counted.filter((t) => (t.month ?? monthKeyOf(t.date.toDate())) === month),
      transfers: trs.filter((t) => monthKeyOf(t.date.toDate()) === month),
      linkedEver,
      allocations: allocations.filter((a) => a.months?.includes(month)),
      justifications: justifications.filter((j) => j.month === month),
      accounts,
      categories,
      incomeLines,
      investments,
      invested,
      ctx,
    }),
  }));
  const category = new Map(categories.map((c) => [c.id, c.name]));
  const baskets: ExportBasket[] = buckets
    .filter((b) => !b.managed)
    .map((b) => ({
      name: b.name,
      type: b.type ?? 'Expense',
      repeats: repeatsOf(b.repeats, b.kind) === 'monthly' ? 'Every month' : 'One time',
      archived: b.archived,
      items: (itemsByBucket[b.id] ?? []).map((i) => ({ name: i.name, amount: toDisplay(ctx, i.amount, i.currency ?? b.currency ?? ctx.base), category: category.get(i.categoryId ?? '') ?? '', done: Boolean(i.completed) })),
    }));
  const walletName = (id: string) => accounts.find((a) => a.id === id)?.name ?? 'A closed wallet';
  return {
    ledger,
    budgets,
    tables: tablesOf(sets, {
      timeZone,
      ledger,
      baskets,
      wallets: accounts.map((a) => ({ name: a.name, type: a.type, currency: a.currency, balance: a.currentBalance, archived: a.archived })),
      budgets,
      checks: checks
        .map((c) => checkSummary({ id: c.id, performedAt: c.performedAt.toDate(), reportedBalances: c.reportedBalances ?? {}, ledgerBalancesAtTime: c.ledgerBalancesAtTime ?? {}, adjustments: c.adjustments }))
        .sort((a, b) => b.date.getTime() - a.date.getTime()),
      walletName,
    }),
  };
}
