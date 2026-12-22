// Export data: reads what each part of the export holds, once, from the
// same Firestore data as Dreda. Transactions go through the ledger the
// Transactions page shows (ledgerTxOf, ledgerRows); budgets through
// monthBudgetFrom, as the Budget page builds them.

import { getCountFromServer, getDocs, limit, orderBy, query, Timestamp, where, type CollectionReference, type Query } from 'firebase/firestore';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import { accountsRef, allocationsRef, bucketLineItemsRef, bucketsRef, categoriesRef, incomeLinesRef, investmentsRef, overspendJustificationsRef, reconciliationsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import {
  countsInFigures,
  type FirestoreAccount,
  type FirestoreAllocation,
  type FirestoreBucket,
  type FirestoreBucketLineItem,
  type FirestoreCategory,
  type FirestoreIncomeLine,
  type FirestoreInvestment,
  type FirestoreOverspendJustification,
  type FirestoreReconciliation,
  type FirestoreTransaction,
  type FirestoreTransfer,
} from '@/src/core/shared/firestore/types';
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

function dated<T>(ref: CollectionReference<T>, w: { from: Date; to: Date } | null, field = 'date'): Query<T> {
  return w ? query(ref, where(field, '>=', Timestamp.fromDate(w.from)), where(field, '<=', Timestamp.fromDate(w.to))) : query(ref);
}

async function firstRecord(uid: string): Promise<Date | null> {
  const snap = await getDocs(query(transactionsRef(uid), orderBy('date', 'asc'), limit(1)));
  return snap.docs[0]?.data().date.toDate() ?? null;
}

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
  const [tx, tr, buckets, accounts, checks, first] = await Promise.all([
    getCountFromServer(dated(transactionsRef(uid), w)),
    getCountFromServer(dated(transfersRef(uid), w)),
    getDocs(bucketsRef(uid)),
    getDocs(accountsRef(uid)),
    getCountFromServer(dated(reconciliationsRef(uid), w, 'performedAt')),
    firstRecord(uid),
  ]);
  const baskets = buckets.docs.map((d) => d.data()).filter((b) => !b.managed);
  return {
    transactions: tx.data().count + tr.data().count,
    baskets: baskets.length,
    items: baskets.reduce((s, b) => s + (b.lineItemCount ?? 0), 0),
    wallets: accounts.docs.filter((d) => !d.data().isSystemWallet).length,
    months: monthsIn(range, now, first).length,
    checks: checks.data().count,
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
  const needBudgets = want('budgets');
  const months = needBudgets ? monthsIn(range, now, await firstRecord(uid)) : [];
  const budgetWindow = months.length ? { from: new Date(`${months[0]}-01T00:00:00`), to: new Date(new Date(`${months[months.length - 1]}-01T00:00:00`).getFullYear(), Number(months[months.length - 1].slice(5)) , 0, 23, 59, 59, 999) } : null;
  const txWindow = needLedger ? w : budgetWindow;
  const get = <T,>(on: boolean, q: () => Query<T>) => (on ? getDocs(q()).then((s) => s.docs.map((d) => ({ ...d.data(), id: d.id }) as T)) : Promise.resolve([] as T[]));

  const [txs, trs, buckets, accounts, categories, checks, linkedEver, allocations, justifications, incomeLines, investments, invested] = await Promise.all([
    get<FirestoreTransaction>(needLedger || needBudgets, () => dated(transactionsRef(uid), txWindow)),
    get<FirestoreTransfer>(needLedger || needBudgets, () => dated(transfersRef(uid), txWindow)),
    get<FirestoreBucket>(want('baskets') || needBudgets, () => query(bucketsRef(uid))),
    get<FirestoreAccount>(true, () => query(accountsRef(uid))),
    get<FirestoreCategory>(want('baskets') || needBudgets, () => query(categoriesRef(uid))),
    get<FirestoreReconciliation>(want('unaccounted'), () => dated(reconciliationsRef(uid), w, 'performedAt')),
    get<FirestoreTransaction>(needBudgets, () => query(transactionsRef(uid), where('bucketItem', '!=', null))),
    get<FirestoreAllocation>(needBudgets, () => query(allocationsRef(uid))),
    get<FirestoreOverspendJustification>(needBudgets, () => query(overspendJustificationsRef(uid))),
    get<FirestoreIncomeLine>(needBudgets, () => query(incomeLinesRef(uid))),
    get<FirestoreInvestment>(needBudgets, () => query(investmentsRef(uid))),
    get<FirestoreTransaction>(needBudgets, () => query(transactionsRef(uid), where('linkedInvestmentId', '>', ''))),
  ]);
  const itemsByBucket: Record<string, FirestoreBucketLineItem[]> = {};
  await Promise.all(
    buckets.map(async (b) => {
      itemsByBucket[b.id] = (await getDocs(bucketLineItemsRef(uid, b.id))).docs.map((d) => ({ ...d.data(), id: d.id }));
    }),
  );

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
      wallets: accounts.filter((a) => !a.isSystemWallet).map((a) => ({ name: a.name, type: a.type, currency: a.currency, balance: a.currentBalance, archived: a.archived })),
      budgets,
      checks: checks
        .map((c) => checkSummary({ id: c.id, performedAt: c.performedAt.toDate(), reportedBalances: c.reportedBalances ?? {}, ledgerBalancesAtTime: c.ledgerBalancesAtTime ?? {}, adjustments: c.adjustments }))
        .sort((a, b) => b.date.getTime() - a.date.getTime()),
      walletName,
    }),
  };
}
