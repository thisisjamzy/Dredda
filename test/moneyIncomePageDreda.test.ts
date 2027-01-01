// The income page on records brought in from Dreda: the golden zip's own
// fields (funding, fundingLineId, bucketItem) are enough to show it.
process.env.TZ = 'Africa/Douala';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Timestamp } from 'firebase/firestore';
import { decodeRows, readTransferPackage } from '../src/entities/Money/model/dredaTransfer';
import { incomePage } from '../src/entities/Money/model/incomePage';
import { monthBudgetFrom, type MonthBudgetSources } from '../src/core/shared/hooks/useMonthBudget';
import { countsInFigures, type FirestoreTransaction } from '../src/core/shared/firestore/types';
import { monthKeyOf } from '../src/core/shared/budget/monthBudget';

test("a brought in salary shows what it was planned for and what was paid from it", async () => {
  const read = await readTransferPackage(new Uint8Array(readFileSync(join(__dirname, 'fixtures/dreda-transfer-v1/dreda-transfer-2026-12-21.zip'))));
  assert.ok(read.ok);
  const docs = decodeRows(read.pkg.rows, { timestamp: (s, ns) => new Timestamp(s, ns), reference: (path) => path });
  const of = (collection: string) => docs.filter((d) => d.collection === collection).map((d) => ({ id: d.path.split('/').pop()!, ...d.data })) as never[];
  const month = '2026-11';
  const inMonth = (t: { date: { toDate(): Date } }) => monthKeyOf(t.date.toDate()) === month;
  const transactions = (of('transactions') as FirestoreTransaction[]).filter((t) => countsInFigures(t) && inMonth(t));
  const itemsByBucket: Record<string, never[]> = {};
  for (const d of docs.filter((x) => x.collection === 'goals/lineItems')) (itemsByBucket[d.path.split('/')[1]] ??= []).push({ id: d.path.split('/')[3], ...d.data } as never);
  const src: MonthBudgetSources = {
    month,
    buckets: of('goals'),
    itemsByBucket,
    transactions,
    transfers: [],
    linkedEver: transactions.filter((t) => t.bucketItem),
    allocations: [],
    justifications: [],
    accounts: of('accounts'),
    categories: of('categories'),
    incomeLines: [],
    ctx: { base: 'XAF', display: 'XAF', rates: {} } as never,
  };
  const v = incomePage('li-salary', { month, now: new Date(2026, 11, 21), budget: monthBudgetFrom(src), entries: { transactions, transfers: [] }, wallets: of('accounts'), fmt: String })!;
  assert.deepEqual([v.name, v.expected, v.received, v.planned, v.spent, v.left], ['Salary', 300000, 300000, 150000, 150000, 150000]);
  assert.deepEqual(v.uses.map((u) => [u.name, u.basket, u.planned, u.spent]), [['Rent', 'Bills', 150000, 150000]]);
  // School fees and the aunt's repayment were paid from the loan, and the market from no income.
  assert.deepEqual(v.payments.map((p) => [p.id, p.asPlanned]), [['t-rent', true]]);
});
