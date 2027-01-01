'use client';

import { useLedgerData, useRecords } from '@/src/core/ledger/client';
import { useMemo } from 'react';
import { unexplainedIn } from '@/src/core/ledger';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useMonthBudget } from '@/src/core/shared/hooks/useMonthBudget';
import { useCategories, useSettings } from '@/src/core/shared/firestore/queries';
import { fundingView, isDebtKey } from '@/src/core/shared/budget/funding';
import { investmentIdOfKey } from '@/src/core/shared/budget/otherIncome';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import type { RepaymentDebt } from '@/src/core/shared/firestore/aggregation';
import type { MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { FirestoreTransaction } from '@/src/core/shared/firestore/types';
import { DEFAULT_TIME_ZONE } from '@/src/core/viewmodels/transactionTime';
import { usePreview } from '@/src/shared/lib/usePreview';
import { gapId, monthOfDay, type EntryLookups } from '../model/entry';
import { countsAsSavings } from '../model/wallets';
import { investmentChoices } from '../model/investments';
import { SAMPLE_ENTRY_LOOKUPS } from './sampleEntry';
import { useInvestments } from './useInvestments';
import { walletViewOf, type DreddaAccount } from './useWallets';

/** What came in this month and where it went, for "Paid from income". */
function incomesOf(budget: MonthBudget, transactions: FirestoreTransaction[], inWallet: (n: number, walletId: string) => number): Pick<EntryLookups, 'incomes' | 'incomeSpent'> {
  const byId = new Map(transactions.map((t) => [t.id, t]));
  const incomeSpent: Record<string, number> = {};
  for (const t of transactions) if (t.type === 'Expense' && !t.bucketItem && t.debtPart !== 'lent' && t.fundingLineId) incomeSpent[t.fundingLineId] = (incomeSpent[t.fundingLineId] ?? 0) + inWallet(t.amount, t.accountId);
  const incomes = fundingView(budget).rows.flatMap((r) => {
    const receipts = (budget.items.find((i) => i.itemId === r.lineId)?.transactionIds ?? []).flatMap((id) => {
      const t = byId.get(id);
      return t ? [{ walletId: t.accountId, amount: inWallet(t.amount, t.accountId), date: t.date.toDate() }] : [];
    });
    return receipts.length ? [{ lineId: r.lineId, name: r.name, receipts, planned: r.assigned }] : [];
  });
  return { incomes, incomeSpent };
}

/** Every choice New entry offers, for the month of the entry's date. */
export function useEntryOptions(day: string) {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview ? undefined : user?.uid;
  const cur = useMonthBudget(preview ? null : monthOfDay(day));
  const { data: categories } = useCategories();
  const { data: settings } = useSettings();
  const invest = useInvestments();
  const l = useLedgerData();
  const book = l.status === 'ready' ? l.book : null;
  const { data: debts } = useRecords('debts', (d) => !d.archivedAt, [], !uid);

  return useMemo((): { loading: boolean; look: EntryLookups; debtFor: (id: string) => RepaymentDebt | null; timeZone: string } => {
    if (preview) return { loading: false, look: SAMPLE_ENTRY_LOOKUPS, debtFor: () => null, timeZone: DEFAULT_TIME_ZONE };
    const ctx = cur.ctx;
    const accounts = (cur.accounts as DreddaAccount[]).filter((a) => !a.archived && !a.isSystemWallet);
    const views = accounts.map((a) => walletViewOf(a, ctx));
    // Debts still open, both ways: paying one back, or being paid back.
    const owed = debts.filter((d) => (d.status ?? 'active') === 'active' && d.currentBalance > 0.5);
    return {
      loading: cur.loading,
      timeZone: settings?.timezone || DEFAULT_TIME_ZONE,
      look: {
        wallets: views.map((w, i) => ({ id: w.id, name: w.name, balance: w.balance, savings: countsAsSavings(w), frozen: w.frozen, locked: w.locked, currency: accounts[i].currency ?? ctx.base, charges: accounts[i].type === 'Mobile Money' })),
        unexplained: book ? [...unexplainedIn(book)].filter(([, n]) => Math.abs(n) > 0.5).map(([walletId, n]) => ({ id: gapId(walletId), walletId, name: `Unexplained in ${book.wallet.get(walletId)?.name ?? 'a wallet'}`, amount: toDisplay(ctx, n, book.wallet.get(walletId)?.currency ?? ctx.base) })) : [],
        items: cur.budget.items
          // Loans and returns are recorded as what they are, not against an item.
          .filter((i) => !i.archived && !i.closed && i.type !== 'Transfer' && !isDebtKey(i.itemId) && !investmentIdOfKey(i.itemId))
          .map((i) => ({
            key: i.key,
            itemId: i.itemId,
            bucketId: i.bucketId,
            bucketName: i.bucketName,
            name: i.name,
            type: i.type,
            categoryId: i.categoryId,
            categoryName: i.categoryName,
            left: Math.max(0, i.available - i.actual),
            accountId: i.accountId,
            planned: i.available,
            due: i.due,
            invests: i.type === 'Expense' && Boolean(cur.buckets.find((b) => b.id === i.bucketId)?.investment),
          })),
        categories: categories.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, type: c.transactionType })),
        unplanned: {
          total: cur.budget.flows.unplannedSpent,
          emergency: [...cur.transactionsById.values()]
            .filter((t) => t.emergency && !t.bucketItem && t.type === 'Expense')
            .reduce((sum, t) => sum + toDisplay(ctx, t.amount, accounts.find((a) => a.id === t.accountId)?.currency ?? ctx.base), 0),
        },
        goals: cur.buckets.filter((b) => b.type === 'Savings' && !b.archived).map((b) => ({ id: b.id, name: b.name })),
        investments: investmentChoices(invest.investments, invest.now),
        ...incomesOf(cur.budget, [...cur.transactionsById.values()], (n, walletId) => toDisplay(ctx, n, accounts.find((a) => a.id === walletId)?.currency ?? ctx.base)),
        incomeWindows: Object.fromEntries(cur.buckets.filter((b) => b.incomeWindow).map((b) => [b.id, b.incomeWindow!])),
        debts: owed.map((d) => ({
          id: d.id,
          name: d.name,
          lender: d.lender ?? '',
          balance: toDisplay(ctx, d.currentBalance, d.currency),
          side: d.direction ?? ('owe' as const),
          planned: (d.paymentPlan.scheduled ?? [])
            .filter((x) => !x.repaymentId)
            .map((x) => ({ id: x.id, date: x.date.toDate(), amount: x.amountMode === 'everything' ? null : toDisplay(ctx, x.amount ?? 0, d.currency) }))
            .sort((a, b) => a.date.getTime() - b.date.getTime()),
        })),
      },
      debtFor: (id) => {
        const d = debts.find((x) => x.id === id);
        return d ? { id: d.id, name: d.name, debtType: d.debtType, principalAmount: d.principalAmount, paymentPlan: d.paymentPlan } : null;
      },
    };
  }, [preview, book, cur.ctx, cur.accounts, cur.loading, cur.budget, cur.buckets, cur.transactionsById, categories, debts, settings, invest.investments, invest.now]);
}
