// What the pages show, from the old records and from the ledger, side by
// side: each month's budget line by line, each debt and each investment.
// Reads a backup and prints. Writes nothing.
//   npm run ledger:pages -- <zip> [answers.json]
import { readFileSync } from 'node:fs';
import { withDebtPlan } from '../../src/core/shared/firestore/debtPlanItems';
import { dueMonths, monthEntries } from '../../src/core/shared/budget/paidEarly';
import { monthBudgetFrom } from '../../src/core/shared/hooks/useMonthBudget';
import { monthTotals } from '../../src/core/shared/budget/monthTotals';
import type { FirestoreBucket, FirestoreBucketLineItem, FirestoreDebt, FirestoreRepayment, FirestoreTransaction } from '../../src/core/shared/firestore/types';
import { debtSourceOf } from '../../src/entities/Money/api/useDebts';
import { investmentSourceOf } from '../../src/entities/Money/api/useInvestments';
import { investmentView } from '../../src/entities/Money/model/investments';
import { debtView } from '../../src/entities/Money/model/debts';
import { addMonths, dayFromDate, rateOnFrom } from '../../src/core/ledger';
import type { OldRecords } from '../../src/core/ledger/move';
import { pageRecords, type PageRecords } from '../../src/core/ledger/view/records';
import { tryMove } from './read';

/** The old records, sorted the way the pages read them. */
export function oldPageRecords(old: OldRecords): PageRecords {
  const buckets = old.baskets as FirestoreBucket[];
  const itemsByBucket = Object.fromEntries(buckets.map((b) => [b.id, old.items.filter((i) => i.goalId === b.id && i.visibility !== 'deleted') as (FirestoreBucketLineItem & { id: string })[]]));
  const repayments: Record<string, FirestoreRepayment[]> = {};
  for (const r of old.repayments) (repayments[r.debtId] ??= []).push(r as FirestoreRepayment);
  return { accounts: old.accounts.filter((a) => !a.isSystemWallet) as never, unaccounted: old.accounts.find((a) => a.isSystemWallet) as never, transactions: old.transactions as never, transfers: old.transfers as never, buckets, itemsByBucket, incomeLines: old.incomeLines as never, debts: old.debts as FirestoreDebt[], repayments, investments: old.investments as never, allocations: old.allocations as never, justifications: old.justifications as never, categories: old.categories as never };
}

export function pagesOf(r: PageRecords, months: string[], now: Date, home: string) {
  const ctx = { base: home, display: home, rates: {} };
  const counted = r.transactions.filter((t) => !t.excluded);
  const linkedEver = counted.filter((t) => t.bucketItem);
  const out = new Map<string, string>();
  const say = (k: string, v: unknown) => out.set(k, typeof v === 'number' ? String(Math.round(v * 100) / 100) : JSON.stringify(v));
  for (const month of months) {
    const due = dueMonths(r.itemsByBucket, r.buckets);
    const own = counted.filter((t) => t.month === month);
    const txs = monthEntries(month, own, linkedEver, due);
    const planned = withDebtPlan({ buckets: r.buckets, itemsByBucket: r.itemsByBucket, debts: r.debts, transactions: txs, now });
    const b = monthBudgetFrom({ month, buckets: planned.buckets, itemsByBucket: planned.itemsByBucket, transactions: planned.transactions, transfers: r.transfers.filter((t) => `${t.date.toDate().getFullYear()}-${String(t.date.toDate().getMonth() + 1).padStart(2, '0')}` === month), linkedEver, allocations: r.allocations.filter((a) => a.months.includes(month)), justifications: r.justifications.filter((j) => j.month === month), accounts: r.accounts, categories: r.categories, incomeLines: r.incomeLines.filter((l) => l.visibility !== 'deleted'), investments: r.investments, invested: counted.filter((t) => t.linkedInvestmentId), ctx });
    for (const i of b.items) {
      const k = `${month} | ${i.bucketName}: ${i.name}`;
      say(`${k} | planned`, i.available);
      say(`${k} | actual`, i.actual);
      if (i.due) say(`${k} | due`, i.due.toDateString());
    }
    const t = monthTotals(b, now) as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(t)) if (typeof v === 'number') say(`${month} | total ${k}`, v);
    say(`${month} | unplanned`, b.flows.unplannedSpent);
  }
  for (const d of r.debts) {
    const s = debtSourceOf(d, r.repayments[d.id] ?? [], () => null, ctx);
    const v = debtView(s, now) as unknown as Record<string, unknown>;
    for (const k of ['status', 'archived', 'principal', 'balance', 'repaid'] as const) say(`debt ${d.name} | ${k}`, s[k]);
    say(`debt ${d.name} | repayments`, s.repayments.map((x) => `${x.date.toDateString()} ${x.amount}`).sort());
    for (const [k, x] of Object.entries(v)) if (['string', 'number', 'boolean'].includes(typeof x)) say(`debt ${d.name} | view ${k}`, x);
  }
  for (const i of r.investments) {
    const v = investmentView(investmentSourceOf(i, counted.filter((t) => t.linkedInvestmentId === i.id), (n) => n, ctx), now) as unknown as Record<string, unknown>;
    for (const [k, x] of Object.entries(v)) if (['string', 'number', 'boolean'].includes(typeof x)) say(`investment ${i.name} | ${k}`, x);
  }
  return out;
}

async function main() {
  const [zip, answers] = process.argv.slice(2);
  const { old, moved, now } = await tryMove(zip, answers ? JSON.parse(readFileSync(answers, 'utf8')) : {});
  const l = moved.ledger;
  const month = dayFromDate(now).slice(0, 7);
  const months = Array.from({ length: 10 }, (_, n) => addMonths(month, n - 6));
  const view = pageRecords({ ledger: l.ledger, wallets: l.wallets, entries: l.entries, baskets: l.baskets, items: l.items, changes: l.changes, months: l.months, categories: l.categories, rateOn: rateOnFrom(l.rates) }, { uid: 'try', today: dayFromDate(now) });
  const [a, b] = [pagesOf(oldPageRecords(old), months, now, l.ledger.homeCurrency), pagesOf(view, months, now, l.ledger.homeCurrency)];
  let same = 0;
  for (const k of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    if (a.get(k) === b.get(k)) same += 1;
    else console.log(`${k}: ${a.get(k) ?? '(not shown)'} -> ${b.get(k) ?? '(not shown)'}`);
  }
  console.log(`${same} the same of ${new Set([...a.keys(), ...b.keys()]).size}`);
}
if (process.argv[1]?.endsWith('pages.ts')) main();
