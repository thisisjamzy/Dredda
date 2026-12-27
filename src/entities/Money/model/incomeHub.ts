// The Income page (design page Income, 22 December 2026): every source of a
// month's money in one list. Regular and one-time income, loans that arrived
// and the investments something is planned from come out of the month budget,
// so their figures are Budget's own. Returns with no plan yet, and money that
// might come in, are listed beside them and never counted in the total.
// Pure; tested in test/moneyIncomeHub.test.ts.

import { debtIdOfKey, debtFundingKey, fundingView, isDebtKey } from '@/src/core/shared/budget/funding';
import type { ItemMonth, MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { MonthTotals } from '@/src/core/shared/budget/monthTotals';
import { investmentIdOfKey, investmentLineKey } from '@/src/core/shared/budget/otherIncome';
import type { FieldDef } from '@/src/core/shared/listQuery/engine';
import type { IncomeForecast } from '@/src/core/viewmodels/incomeLines';
import { monthWord } from './baskets';
import type { ItemDates } from './budget';
import type { DebtSource } from './debts';
import { amount, marked, monthName, shortDay } from './format';
import { isSettled, onDays, returnsIn, type InvestmentSource } from './investments';

const r2 = (n: number) => Math.round(n * 100) / 100;
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export type SourceKind = 'monthly' | 'once' | 'investment' | 'loan';
export type Confidence = IncomeForecast['confidence'];
export const CONFIDENCE_WORD: Record<Confidence, string> = { confirmed: 'Confirmed', likely: 'Likely', uncertain: 'Not sure' };

/** Money that might come in and is not a loan: a gift, a job. */
export interface IncomeForecastLine {
  id: string;
  name: string;
  amount: number;
  date: Date;
  walletId: string | null;
  confidence: Confidence;
  state: IncomeForecast['state'];
}

export interface IncomeRow {
  /** The key its links use: an item or line id, `investment:<id>` or `debt:<id>`. */
  id: string;
  kind: SourceKind;
  name: string;
  /** "Still expecting 90 000", "Completed", "Forecast, likely". */
  status: string;
  /** "Every week, MTN Mobile Money", "Loan, came in 15 Sep". */
  note: string;
  /** Null for a forecast, which has a clock instead. */
  percent: number | null;
  received: number;
  expected: number;
  planned: number;
  free: number;
  forecast: boolean;
  /** In the month's total. */
  counted: boolean;
  state: 'in' | 'part' | 'none' | 'forecast';
  walletId: string | null;
  due: Date | null;
  /** Archived or stopped: kept for what came in, shown under Stopped only. */
  stopped?: boolean;
}

export interface IncomeHub {
  rows: IncomeRow[];
  /** "3 regular, 2 from investments, 1 loan" */
  sub: string;
  /** Investment returns expected this month that have no plan, so are not counted. */
  returnsLeftOut: number;
  /** Money that might come in this month. */
  forecast: { total: number; count: number; first: IncomeRow | null; withIt: number };
}

export interface HubInput {
  month: string;
  now: Date;
  budget: MonthBudget;
  totals: MonthTotals;
  dates: ItemDates;
  investments: InvestmentSource[];
  debts: DebtSource[];
  forecasts: IncomeForecastLine[];
  walletName: (id: string | null) => string;
}

/** Everything the month plans to pay from one source, forecasts included. */
export function plannedUses(budget: Pick<MonthBudget, 'items'>, lineId: string): { item: ItemMonth; amount: number }[] {
  return budget.items
    .filter((i) => i.type !== 'Income' && !i.archived)
    .flatMap((item) => {
      const share = item.funding.find((f) => f.lineId === lineId);
      return share ? [{ item, amount: share.amount }] : [];
    });
}

const EVERY: Record<string, string> = { Once: 'One time', Daily: 'Every day', Weekdays: 'Every weekday, Monday to Friday', Weekly: 'Every week', Monthly: 'Every month', Quarterly: 'Every 3 months', Yearly: 'Every year' };
export const everyWord = (frequency: string) => EVERY[frequency] ?? 'Every month';
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const count = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);

/** Where it stands: all in, part of it, late, or the day it is expected. */
export function statusOf(input: { expected: number; received: number; dates: Date[]; month: string; now: Date }): string {
  const { expected, received, month, now } = input;
  const dates = [...input.dates].sort((a, b) => a.getTime() - b.getTime());
  if (received > 0.5 && received >= expected - 0.5) return 'Completed';
  if (month < keyOf(now)) return received > 0.5 ? `${amount(expected - received)} did not come in` : 'Did not come in';
  const unit = dates.length ? expected / dates.length : 0;
  const late = r2(unit * dates.filter((d) => d < startOf(now)).length - received);
  if (late > 0.5) return `${amount(late)} is late`;
  if (received > 0.5) return `Still expecting ${amount(expected - received)}`;
  if (!dates.length) return `Expected in ${monthWord(month)}`;
  return dates.length > 1 ? `First one ${shortDay(dates[0])}` : `Expected ${shortDay(dates[0])}`;
}

const percentOf = (received: number, expected: number) => (expected > 0 ? Math.min(received >= expected - 0.5 ? 100 : 99, Math.round((received / expected) * 100)) : received > 0 ? 100 : 0);

export function incomeHub(input: HubInput): IncomeHub {
  const { month, now, budget, totals, dates, walletName } = input;
  const items = new Map(budget.items.filter((i) => i.type === 'Income').map((i) => [i.itemId, i]));
  const invested = new Map(input.investments.map((i) => [i.id, i]));
  const rows: IncomeRow[] = [];

  const money = (expected: number, received: number, planned: number) => ({
    expected,
    received,
    planned,
    free: r2(Math.max(expected, received) - planned),
    percent: percentOf(received, expected),
    state: received > 0.5 ? (received >= expected - 0.5 ? ('in' as const) : ('part' as const)) : ('none' as const),
  });
  const investmentNote = (i: InvestmentSource) => (i.plan ? `Investment, ${i.plan.every === 'year' ? 'once a year' : lower(onDays(i.plan))}` : 'Investment');

  // What Budget counts.
  for (const r of fundingView(budget).rows) {
    const i = items.get(r.lineId);
    if (!i || (r.expected <= 0.5 && r.received <= 0.5)) continue;
    const days = i.dueDates.length ? i.dueDates : (dates.get(r.lineId) ?? (r.due ? [r.due] : []));
    const wallet = i.toAccountId ?? r.accountId;
    const base = { id: r.lineId, name: r.name, ...money(r.expected, r.received, r.assigned), free: r.free, forecast: false, counted: true, walletId: wallet, due: days[0] ?? null, stopped: Boolean(i.archived) };
    const source = invested.get(investmentIdOfKey(r.lineId) ?? '');
    if (isDebtKey(r.lineId)) rows.push({ ...base, kind: 'loan', status: 'Completed', note: `Loan, came in ${dayOf(days[0], month)}` });
    else if (source) rows.push({ ...base, kind: 'investment', status: statusOf({ expected: r.expected, received: r.received, dates: days, month, now }), note: investmentNote(source) });
    else
      rows.push({
        ...base,
        kind: i.frequency === 'Once' || !i.recurring ? 'once' : 'monthly',
        status: statusOf({ expected: r.expected, received: r.received, dates: days, month, now }),
        note: [i.recurring ? everyWord(i.frequency) : 'One time', walletName(wallet)].filter(Boolean).join(', '),
      });
  }
  rows.sort((a, b) => b.expected - a.expected);

  // Loans from before that this month still spends from.
  for (const d of input.debts) {
    const id = debtFundingKey(d.id);
    if (d.side !== 'owe' || d.expected || d.status === 'not_happened' || d.status === 'planned' || items.has(id)) continue;
    const planned = r2(plannedUses(budget, id).reduce((s, u) => s + u.amount, 0));
    if (planned <= 0.5) continue;
    rows.push({ id, kind: 'loan', name: d.name, status: `${amount(planned)} of it planned here`, note: `Loan, came in ${dayOf(d.startDate, month)}`, ...money(d.principal, d.principal, planned), free: 0, forecast: false, counted: false, walletId: d.walletId, due: d.startDate });
  }

  // Money that might come in.
  const maybe: IncomeRow[] = [];
  const forecastRow = (id: string, kind: SourceKind, name: string, n: number, date: Date, confidence: Confidence, walletId: string | null): IncomeRow => {
    const planned = r2(plannedUses(budget, id).reduce((s, u) => s + u.amount, 0));
    const word = `${date < startOf(now) ? 'was expected' : 'might come'} ${shortDay(date)}`;
    return { id, kind, name, status: `Forecast, ${lower(CONFIDENCE_WORD[confidence])}`, note: kind === 'loan' ? `Loan, ${word}` : `One time, ${word}`, percent: null, received: 0, expected: n, planned, free: r2(n - planned), forecast: true, counted: false, state: 'forecast', walletId, due: date };
  };
  for (const d of input.debts)
    if (d.status === 'planned' && d.expected && !d.archived && keyOf(d.expected.date) === month) maybe.push(forecastRow(debtFundingKey(d.id), 'loan', d.name, d.expected.amount, d.expected.date, d.expected.confidence ?? (d.expected.confirmed ? 'confirmed' : 'likely'), d.expected.walletId));
  for (const f of input.forecasts) if (f.state === 'planned' && keyOf(f.date) === month) maybe.push(forecastRow(f.id, 'once', f.name, f.amount, f.date, f.confidence, f.walletId));
  maybe.sort((a, b) => a.due!.getTime() - b.due!.getTime());
  rows.push(...maybe);

  // Returns nothing is planned from yet.
  let returnsLeftOut = 0;
  for (const s of input.investments) {
    const id = investmentLineKey(s.id);
    if (items.has(id)) continue;
    const { expected, received, days } = monthOfReturns(s, month);
    if (expected <= 0.5 && received <= 0.5) continue;
    returnsLeftOut += Math.max(expected, received);
    rows.push({ id, kind: 'investment', name: s.name, status: statusOf({ expected, received, dates: days, month, now }), note: investmentNote(s), ...money(expected, received, 0), forecast: false, counted: false, walletId: s.plan?.walletId ?? null, due: days[0] ?? null });
  }

  const of = (f: (r: IncomeRow) => boolean) => rows.filter((r) => !r.stopped && f(r)).length;
  const total = r2(maybe.reduce((s, r) => s + r.expected, 0));
  return {
    rows,
    sub:
      [
        ...count(of((r) => r.kind === 'monthly'), 'regular', 'regular'),
        ...count(of((r) => r.kind === 'once' && !r.forecast), 'one-time', 'one-time'),
        ...count(of((r) => r.kind === 'investment'), 'from an investment', 'from investments'),
        ...count(of((r) => r.kind === 'loan' && !r.forecast), 'loan', 'loans'),
        ...count(maybe.length, 'forecast', 'forecasts'),
      ].join(', ') || `Nothing expected in ${monthWord(month)}`,
    returnsLeftOut: r2(returnsLeftOut),
    forecast: { total, count: maybe.length, first: maybe[0] ?? null, withIt: r2(totals.income.expected + total) },
  };
}

const dayOf = (d: Date | undefined, month: string) => (d ? (keyOf(d) === month ? shortDay(d) : `${d.getDate()} ${monthName(d).slice(0, 3)}`) : 'this month');

/** An investment's month: what it should pay, what it paid, and the days. */
export function monthOfReturns(s: InvestmentSource, month: string): { expected: number; received: number; days: Date[]; entries: InvestmentSource['entries'] } {
  const days = returnsIn(s, month);
  const entries = s.entries.filter((e) => e.part === 'return' && !isSettled(e) && !e.elsewhere && keyOf(e.date) === month);
  return { expected: r2(days.reduce((t, d) => t + d.amount, 0)), received: r2(entries.reduce((t, e) => t + e.amount, 0)), days: days.map((d) => d.date), entries };
}

/** The quiet box under the card: a forecast first, then returns left out. */
export function hubNotes(hub: IncomeHub, month: string, expected: number): { key: 'forecast' | 'returns'; text: string; href: string | null; action: string | null }[] {
  const out: ReturnType<typeof hubNotes> = [];
  const { forecast } = hub;
  if (forecast.first) {
    const one = forecast.count === 1;
    const loan = forecast.first.kind === 'loan';
    out.push({
      key: 'forecast',
      text: `${marked(forecast.total)} more might come in${one ? ` on ${shortDay(forecast.first.due!)}` : ''}. ${monthWord(month)} would then be ${marked(forecast.withIt)}. It is not counted yet.`,
      href: one ? forecast.first.id : null,
      action: one ? (loan ? 'See the loan' : 'See it') : null,
    });
  }
  if (hub.returnsLeftOut > 0.5) out.push({ key: 'returns', text: `${marked(hub.returnsLeftOut)} in investment returns has no plan yet. It joins your ${marked(expected)} once you plan it.`, href: null, action: null });
  return out;
}

// ---- The list ----

/** Where each income stands (James, 27 December 2026): active first, and
 *  stopped or archived income only under Stopped. The kind is a filter. */
export type SourceTab = 'active' | 'toplan' | 'coming' | 'in' | 'forecast' | 'stopped';
export const SOURCE_TABS: { value: SourceTab; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'toplan', label: 'To plan' },
  { value: 'coming', label: 'Still to come' },
  { value: 'in', label: 'Came in' },
  { value: 'forecast', label: 'Forecasts' },
  { value: 'stopped', label: 'Stopped' },
];
export const EMPTY_TAB: Record<SourceTab, string> = {
  active: 'No money is expected this month. Add what comes in with the plus.',
  toplan: 'Everything that came in has a plan.',
  coming: 'Nothing more is expected this month.',
  in: 'Nothing has come in this month yet.',
  forecast: 'No money that might come in this month.',
  stopped: 'No stopped or archived income.',
};
export const inTab = (r: IncomeRow, tab: SourceTab): boolean => {
  if (tab === 'stopped') return Boolean(r.stopped);
  if (r.stopped) return false;
  if (tab === 'forecast') return r.forecast;
  if (r.forecast) return false;
  if (tab === 'toplan') return r.received > 0.5 && r.free > 0.5;
  if (tab === 'coming') return r.state !== 'in';
  if (tab === 'in') return r.state === 'in' || r.state === 'part';
  return true;
};

export const KIND_WORD: Record<SourceKind, string> = { monthly: 'Regular', once: 'One-time', investment: 'Investment', loan: 'Loan' };

/** Income that stopped (its last month is before this one) or whose basket is archived, for Stopped. */
export function stoppedIncome(
  buckets: { id: string; name: string; type?: string; archived?: boolean }[],
  items: Record<string, { id: string; name: string; amount: number; archived?: boolean; retiredAfter?: string | null; accountId: string | null; toAccountId?: string | null }[]>,
  month: string,
  shown: Set<string>,
): IncomeRow[] {
  const out: IncomeRow[] = [];
  for (const b of buckets) {
    if (b.type !== 'Income') continue;
    for (const i of items[b.id] ?? []) {
      if (shown.has(i.id)) continue;
      const ended = i.retiredAfter && i.retiredAfter < month ? i.retiredAfter : null;
      if (!b.archived && !i.archived && !ended) continue;
      out.push({
        id: i.id,
        kind: 'monthly',
        name: i.name,
        status: ended ? `Stopped after ${monthWord(ended)}` : 'Archived',
        note: b.name,
        percent: null,
        received: 0,
        expected: 0,
        planned: 0,
        free: 0,
        forecast: false,
        counted: false,
        state: 'none',
        walletId: i.toAccountId ?? i.accountId,
        due: null,
        stopped: true,
      });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function incomeFields(rows: IncomeRow[], walletName: (id: string | null) => string): FieldDef<IncomeRow>[] {
  const wallets = [...new Set(rows.flatMap((r) => (r.walletId ? [r.walletId] : [])))];
  return [
    { id: 'kind', label: 'Kind', type: 'select', get: (r) => r.kind, options: (Object.keys(KIND_WORD) as SourceKind[]).map((k) => ({ value: k, label: KIND_WORD[k] })) },
    { id: 'state', label: 'Came in', type: 'select', get: (r) => r.state, options: [{ value: 'in', label: 'All in' }, { value: 'part', label: 'Part of it' }, { value: 'none', label: 'Not yet' }, { value: 'forecast', label: 'Forecast' }] },
    { id: 'plan', label: 'Plan', type: 'select', get: (r) => (r.free > 0.5 ? 'left' : 'all'), options: [{ value: 'left', label: 'Some left to plan' }, { value: 'all', label: 'All planned' }] },
    { id: 'wallet', label: 'Wallet', type: 'select', get: (r) => r.walletId, options: wallets.map((w) => ({ value: w, label: walletName(w) })) },
    { id: 'name', label: 'Name', type: 'text', get: (r) => r.name, searchable: true },
  ];
}
export const INCOME_LIST_ID = 'income-list';
export const INCOME_DEFAULTS = { filters: [], advanced: null, sorts: [], search: '' };

export const incomeHref = (id: string, month?: string | null) => `/income/${encodeURIComponent(id)}${month ? `?month=${month}` : ''}`;
export { debtIdOfKey, investmentIdOfKey };

// ---- One income ----

export interface IncomeReceipt {
  id: string;
  date: Date;
  amount: number;
  walletId: string;
  name: string;
}

export interface PlannedSpend {
  key: string;
  basket: string;
  itemId: string;
  bucketId: string;
  name: string;
  /** "Food, Tue 8 Dec", "Monthly bills, due Fri 18 Dec". */
  note: string;
  planned: number;
  spent: number;
  /** "5 000 more", "7 000 less", "As planned", "Not paid yet". */
  word: string;
  /** The same, in full: "5 000 more than planned", "Paid as planned". */
  how: string;
  /** "Tue 8 Dec" once paid, "Due Fri 18 Dec" before. */
  day: string;
  /** More or less than planned: said in black, not grey. */
  differs: boolean;
}

/** Planned against spent, item by item, and how far off each one is. */
export function plannedSpends(input: {
  uses: { itemId: string; bucketId: string; name: string; basket: string; planned: number; spent: number }[];
  payments: { date: Date; itemId?: string | null }[];
  budget: Pick<MonthBudget, 'items'>;
  /** The month is over: what was not spent is "less", no longer "to go". */
  ended: boolean;
  /** A loan that came in short: these parts of the plan are not covered. */
  short?: Map<string, number>;
}): PlannedSpend[] {
  const items = new Map(input.budget.items.map((i) => [i.itemId, i]));
  return input.uses.map((u) => {
    const item = items.get(u.itemId);
    const last = input.payments.filter((p) => p.itemId === u.itemId).sort((a, b) => b.date.getTime() - a.date.getTime())[0];
    const due = item?.dueDates[0] ?? item?.due ?? null;
    const gap = r2(u.spent - u.planned);
    const unpaid = u.spent <= 0.5;
    // Until the month is over it still counts as left to spend, so it is not "less" yet.
    const done = input.ended || !item || item.closed || item.actual >= item.available - 0.5;
    const word = unpaid ? 'Not paid yet' : gap > 0.5 ? `${amount(gap)} more` : gap < -0.5 ? (done ? `${amount(-gap)} less` : `${amount(-gap)} to go`) : 'As planned';
    const how = word === 'As planned' ? 'Paid as planned' : / (more|less)$/.test(word) ? `${word} than planned` : word;
    const day = last ? shortDay(last.date) : due ? `Due ${shortDay(due)}` : '';
    return { key: u.itemId, basket: u.basket, itemId: u.itemId, bucketId: u.bucketId, name: u.name, note: [u.basket, last ? shortDay(last.date) : due ? `due ${shortDay(due)}` : ''].filter(Boolean).join(', '), planned: u.planned, spent: u.spent, word, how, day, differs: !unpaid && Math.abs(gap) > 0.5 };
  });
}

export interface PlanFigures {
  planned: number;
  spent: number;
  /** Spent as a share of the plan. */
  percent: number;
  /** Still to spend, item by item: one paid beyond its plan never makes another look paid. */
  left: number;
  over: number;
  overCount: number;
  baskets: { id: string; name: string; planned: number; spent: number }[];
}

/** The plan's own sums, all of it and basket by basket, as Dreda's "Planned and spent". */
export function planFigures(uses: { bucketId: string; basket: string; planned: number; spent: number }[]): PlanFigures {
  const sum = (list: number[]) => r2(list.reduce((s, n) => s + n, 0));
  const planned = sum(uses.map((u) => u.planned));
  const spent = sum(uses.map((u) => u.spent));
  const over = uses.map((u) => u.spent - u.planned).filter((n) => n > 0.5);
  const baskets = [...new Map(uses.map((u) => [u.bucketId, u.basket]))].map(([id, name]) => {
    const own = uses.filter((u) => u.bucketId === id);
    return { id, name, planned: sum(own.map((u) => u.planned)), spent: sum(own.map((u) => u.spent)) };
  });
  return { planned, spent, percent: planned > 0 ? Math.round((spent / planned) * 100) : 0, left: sum(uses.map((u) => Math.max(0, u.planned - u.spent))), over: sum(over), overCount: over.length, baskets };
}

/** Six months of what one income brought in, the month shown last. */
export function incomeBars(receipts: IncomeReceipt[], month: string, expected: number): { month: string; label: string; value: number; expected: number | null; current: boolean }[] {
  const [y, m] = month.split('-').map(Number);
  const first = receipts.length ? keyOf(receipts.reduce((a, r) => (r.date < a.date ? r : a)).date) : month;
  return Array.from({ length: 6 }, (_, n) => {
    const key = keyOf(new Date(y, m - 6 + n, 1));
    const current = key === month;
    return { month: key, label: monthWord(key).slice(0, 3), value: r2(receipts.filter((r) => keyOf(r.date) === key).reduce((s, r) => s + r.amount, 0)), expected: current && expected > 0.5 ? expected : null, current };
  }).filter((b) => b.current || b.month >= first);
}

/** "200k", "1.2M", "850": short enough to sit over a bar. */
export function shortAmount(n: number): string {
  if (n >= 999_500) return `${String(Math.round(n / 100_000) / 10)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return amount(n);
}

const PER: Record<string, [days: number, word: string]> = { Daily: [1, 'a day'], Weekdays: [1, 'a weekday'], Weekly: [7, 'a week'], Monthly: [30, 'a month'], Quarterly: [91, 'every 3 months'], Yearly: [365, 'a year'] };

/** Started, Comes in, Usually, All time. */
export function incomeFacts(input: { receipts: IncomeReceipt[]; frequency: string; when: string | null }): { label: string; value: string }[] {
  const list = [...input.receipts].sort((a, b) => a.date.getTime() - b.date.getTime());
  const total = r2(list.reduce((s, r) => s + r.amount, 0));
  const per = PER[input.frequency];
  // The middle payment, so one unusual month does not move it.
  const sizes = list.map((r) => r.amount).sort((a, b) => a - b);
  const usual = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
  return [
    ...(list.length ? [{ label: 'Started', value: `${shortDay(list[0].date)} ${list[0].date.getFullYear()}` }] : []),
    { label: 'Comes in', value: [everyWord(input.frequency), input.when].filter(Boolean).join(', ') },
    ...(usual > 0 && per && list.length > 1 ? [{ label: 'Usually', value: `${amount(usual)} ${per[1]}` }] : []),
    { label: 'All time', value: list.length ? amount(total) : 'Nothing yet' },
  ];
}

/** The next day some of it is expected, after today. */
export function nextIncome(dates: Date[], expected: number, received: number, now: Date): { date: Date; amount: number } | null {
  if (!dates.length || received >= expected - 0.5) return null;
  const next = [...dates].sort((a, b) => a.getTime() - b.getTime()).find((d) => d >= startOf(now));
  return next ? { date: next, amount: r2(Math.min(expected - received, expected / dates.length)) } : null;
}
