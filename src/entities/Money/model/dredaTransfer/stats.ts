// stats/home, statsMonthly and statsBudgetProgress worked out again from
// the ledger, with the maths of aggregation.ts's
// writeTransactionContribution (totals converted to the home currency with
// Dredda's own convert and rates), so the import can compare them with
// Dreda's stored copies and Dredda can write fresh ones. Budget progress is
// Dreda's legacy figure: spending in each rule's category in the month,
// against the rule's amount.
//
// Pure: records are encoded documents (times as {"$ts"}).

import { buildCurrencyContext, convert, round2 } from '@/src/core/shared/firestore/currency';
import type { FirestoreExchangeRate } from '@/src/core/shared/firestore/types';
import type { Encoded } from './encode';
import { sameAmount } from './compare';

export interface EncodedDoc {
  path: string;
  collection: string;
  id: string;
  encoded: { [key: string]: Encoded };
}

export interface MonthStats {
  totalIncome: number;
  totalExpense: number;
  transactionCount: number;
  perCategorySpend: Record<string, number>;
  perCategoryCount: Record<string, number>;
}

export interface RebuiltStats {
  home: { totalBalanceBase: number; thisMonthIncome: number; thisMonthExpense: number };
  monthly: Record<string, MonthStats>;
  budgetProgress: Record<string, { rules: Record<string, { spent: number; budget: number }> }>;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const timeOf = (v: Encoded | undefined) => (v && typeof v === 'object' && !Array.isArray(v) && typeof v.$ts === 'string' ? new Date(v.$ts) : null);

export function monthIn(at: Date, timeZone: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}`;
}

export function rebuildStatsFrom(docs: EncodedDoc[], timeZone: string, now: Date, budgetRules: EncodedDoc[] = [], budgetMonths: string[] = []): RebuiltStats {
  const list = (c: string) => docs.filter((d) => d.collection === c);
  const app = list('settings').find((d) => d.id === 'app')?.encoded ?? {};
  const rates = list('exchangeRates').map((d) => ({ id: d.id, rateToBase: num(d.encoded.rateToBase ?? d.encoded.rate) }) as FirestoreExchangeRate);
  const ctx = buildCurrencyContext(rates, String(app.defaultCurrency ?? 'XAF'), String(app.displayCurrency ?? app.defaultCurrency ?? 'XAF'));
  const accounts = list('accounts');
  const currencyOf = new Map(accounts.map((a) => [a.id, String(a.encoded.currency ?? ctx.base)]));
  const thisMonth = monthIn(now, timeZone);

  const monthly: Record<string, MonthStats> = {};
  const home = { totalBalanceBase: 0, thisMonthIncome: 0, thisMonthExpense: 0 };
  const spentIn = new Map<string, number>();
  for (const t of list('transactions')) {
    const d = t.encoded;
    if (d.excluded) continue;
    const at = timeOf(d.date);
    if (!at) continue;
    const month = monthIn(at, timeZone);
    const signed = d.direction === 'Inflow' ? num(d.amount) : -num(d.amount);
    const converted = convert(signed, currencyOf.get(String(d.accountId)) ?? ctx.base, ctx.base, ctx.rates);
    const income = converted > 0 ? converted : 0;
    const expense = converted < 0 ? -converted : 0;
    const m = (monthly[month] ??= { totalIncome: 0, totalExpense: 0, transactionCount: 0, perCategorySpend: {}, perCategoryCount: {} });
    m.totalIncome = round2(m.totalIncome + income);
    m.totalExpense = round2(m.totalExpense + expense);
    m.transactionCount += 1;
    const cat = typeof d.categoryId === 'string' && d.categoryId ? d.categoryId : null;
    if (cat) {
      m.perCategorySpend[cat] = round2((m.perCategorySpend[cat] ?? 0) + (d.type === 'Income' ? income - expense : expense - income));
      m.perCategoryCount[cat] = (m.perCategoryCount[cat] ?? 0) + 1;
      if (d.direction === 'Outflow') spentIn.set(`${month}|${cat}`, round2((spentIn.get(`${month}|${cat}`) ?? 0) + expense));
    }
    if (month === thisMonth) {
      home.thisMonthIncome = round2(home.thisMonthIncome + income);
      home.thisMonthExpense = round2(home.thisMonthExpense + expense);
    }
  }
  // Net worth: every wallet's balance in the home currency (frozen savings never left it).
  for (const a of accounts) home.totalBalanceBase = round2(home.totalBalanceBase + convert(num(a.encoded.currentBalance), currencyOf.get(a.id) ?? ctx.base, ctx.base, ctx.rates));

  const budgetProgress: RebuiltStats['budgetProgress'] = {};
  for (const month of budgetMonths) {
    const rules: Record<string, { spent: number; budget: number }> = {};
    for (const r of budgetRules) rules[r.id] = { spent: spentIn.get(`${month}|${String(r.encoded.categoryId)}`) ?? 0, budget: num(r.encoded.amount) };
    budgetProgress[month] = { rules };
  }
  return { home, monthly, budgetProgress };
}

export interface StatsLine {
  label: string;
  expected: number;
  got: number;
  ok: boolean;
}

type Stored = Record<string, Record<string, unknown>>;

/** Dreda's stored copies against the rebuilt figures. A figure Dreda never stored is not compared; one it stored must agree. */
export function compareStats(rebuilt: RebuiltStats, stored: { stats: Stored; statsMonthly: Stored; statsBudgetProgress: Stored }): StatsLine[] {
  const out: StatsLine[] = [];
  const line = (label: string, expected: number, got: number) => out.push({ label, expected, got, ok: sameAmount(expected, got) });
  const has = (o: Record<string, unknown>, ...keys: string[]) => keys.find((k) => typeof o[k] === 'number');
  const home = stored.stats.home;
  if (home) {
    const k = has(home, 'totalBalanceBase', 'totalBalance');
    if (k) line('Total balance', num(home[k]), rebuilt.home.totalBalanceBase);
  }
  for (const [month, s] of Object.entries(stored.statsMonthly)) {
    const r = rebuilt.monthly[month] ?? { totalIncome: 0, totalExpense: 0, transactionCount: 0, perCategorySpend: {}, perCategoryCount: {} };
    const inc = has(s, 'totalIncome', 'income');
    if (inc) line(`${month} income`, num(s[inc]), r.totalIncome);
    // Dreda's copy may keep savings apart from expense; aggregation counts both as money out.
    if (typeof s.totalExpense === 'number') line(`${month} money out`, s.totalExpense, r.totalExpense);
    else if (typeof s.expense === 'number') line(`${month} money out`, s.expense + num(s.savings), r.totalExpense);
    if (typeof s.transactionCount === 'number') line(`${month} entries`, s.transactionCount, r.transactionCount);
    const per = (s.perCategorySpend ?? {}) as Record<string, unknown>;
    for (const [cat, v] of Object.entries(per)) line(`${month} spent in ${cat}`, num(v), r.perCategorySpend[cat] ?? 0);
  }
  for (const [month, s] of Object.entries(stored.statsBudgetProgress)) {
    const rules = (s.rules ?? {}) as Record<string, { spent?: unknown; budget?: unknown }>;
    for (const [id, v] of Object.entries(rules)) {
      const r = rebuilt.budgetProgress[month]?.rules[id] ?? { spent: 0, budget: 0 };
      line(`${month} old budget rule ${id}, spent`, num(v.spent), r.spent);
      line(`${month} old budget rule ${id}, budget`, num(v.budget), r.budget);
    }
  }
  return out;
}
