// Baskets (design page Baskets): every basket's plan across months. When an
// item applies and how much it plans each month come from Dreda's own rule
// (monthBudget.ts's itemOccurrenceDetail, which reads the basket's cadence);
// what was paid comes from the payments linked to its items, counted in the
// month of their date, as Dreda counts them. Pure: tested in
// test/moneyBaskets.test.ts.

import { oneTimeMonth } from '@/src/core/shared/budget/paidEarly';
import { addMonths, itemOccurrenceDetail, monthKeyOf, type BudgetItemLike } from '@/src/core/shared/budget/monthBudget';
import { basketCadenceOf, type CadenceBasket } from '@/src/core/shared/budget/cadence';
import type { BasketCadence, IncomeMode } from '@/src/core/shared/firestore/types';
import { amount } from './format';
import type { FieldDef, ListQuery } from '@/src/core/shared/listQuery/engine';
import { shortMonth } from '@/src/shared/lib/dates';

export type BasketFlow = 'expense' | 'income' | 'savings' | 'transfer';
/** Regular (every week or month), once, a month's extras one by one, or a few times a year. */
export type BasketShape = 'regular' | 'once' | 'month_by_month' | 'seasonal';

type Stamp = { toDate(): Date };

/** Savings (James, 24 December 2026): what is already set aside, and how it grows. */
export interface SavingsStart {
  walletId: string;
  mode: 'all' | 'amount' | 'percent';
  /** An amount, or a percentage; unused for all. */
  value: number;
}
export interface SavingsPlan {
  start: SavingsStart | null;
  growth: 'schedule' | 'by_date' | 'whenever';
  /** Whenever: the wallet should not go under this. */
  floor: number | null;
  /** Taken automatically on the day (a standing order), not moved by hand. */
  auto?: boolean;
}

/** The fields of a Dreda bucket the Baskets pages read. */
export interface BasketSource extends CadenceBasket {
  id: string;
  name: string;
  description?: string;
  type?: 'Expense' | 'Income' | 'Savings' | 'Transfer';
  archived: boolean;
  deadline: Stamp | null;
  targetAmount?: number | null;
  /** Every expense in it is also money put into an investment. */
  investment?: boolean | null;
  defaultPaidFrom?: string | null;
  repeats?: 'monthly' | 'once' | null;
  kind?: 'Fixed' | 'Variable';
  /** What people said on the form; absent: worked out. */
  amountsKind?: 'fixed' | 'variable' | null;
  savingsPlan?: SavingsPlan | null;
  currency?: string;
  createdAt?: Stamp;
  /** Closed for a month (yyyy-MM), with how it went. */
  closedMonths?: Record<string, unknown> | null;
}

/** The fields of a Dreda bucket line item the Baskets pages read. */
export type BasketItemSource = BudgetItemLike & {
  accountId: string | null;
  toAccountId?: string | null;
  incomeMode?: IncomeMode | null;
  description?: string;
};

/** Money recorded against an item: out for spending and savings, in for income. */
export interface BasketPayment {
  bucketId: string;
  itemId: string;
  amount: number;
  date: Date;
  walletId: string | null;
}

export interface PlanRow {
  key: string;
  itemId: string;
  name: string;
  categoryId: string | null;
  walletId: string | null;
  toWalletId: string | null;
  due: Date | null;
  amount: number;
  paid: number;
  paidOn: Date | null;
  done: boolean;
}

export interface BasketPlan {
  id: string;
  name: string;
  description: string;
  flow: BasketFlow;
  cadence: BasketCadence;
  shape: BasketShape;
  incomeMode: IncomeMode | null;
  deadline: Date | null;
  target: number | null;
  /** Where its items are paid from (income: where the money goes). */
  walletId: string | null;
  /** Savings: the wallet the money is kept in. */
  toWalletId: string | null;
  itemCount: number;
  /** month → what it plans that month. */
  planned: Record<string, number>;
  /** month → what was recorded against its items that month. */
  paid: Record<string, number>;
  /** month → one row per occurrence. */
  rows: Record<string, PlanRow[]>;
  /** Everything recorded against it, every month. */
  paidEver: number;
  payments: BasketPayment[];
  /** The first month it plans or records anything. */
  firstMonth: string | null;
  /** Spending only: fixed when it is regular and every item repeats, unless people set it (amountsKind). */
  kind: 'fixed' | 'variable' | null;
  savingsPlan: SavingsPlan | null;
}

const FLOW: Record<string, BasketFlow> = { Expense: 'expense', Income: 'income', Savings: 'savings', Transfer: 'transfer' };
const r2 = (n: number) => Math.round(n * 100) / 100;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-12" → "December" (with the year when asked). */
export function monthWord(month: string, withYear = false): string {
  const [y, m] = month.split('-').map(Number);
  return withYear ? `${MONTHS[m - 1]} ${y}` : MONTHS[m - 1];
}
const monthShort = (month: string) => monthWord(month).slice(0, 3);
const dayMon = (d: Date) => `${d.getDate()} ${shortMonth(d)}`;

/** The months from `from`, `count` of them. */
export function monthsFrom(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addMonths(from, i));
}

/** The most common value, or null. */
function mostCommon(values: (string | null | undefined)[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  for (const [v, n] of counts) if (!best || n > (counts.get(best) ?? 0)) best = v;
  return best;
}

export interface BuildInput {
  buckets: BasketSource[];
  itemsByBucket: Record<string, BasketItemSource[]>;
  payments: BasketPayment[];
  /** The months to plan, oldest first. */
  months: string[];
  /** An item's amount in the display currency. */
  toDisplay: (n: number, currency: string | null | undefined) => number;
}

/** Every open basket's plan across `months`. */
export function buildBasketPlans({ buckets, itemsByBucket, payments, months, toDisplay }: BuildInput): BasketPlan[] {
  const byItem = new Map<string, BasketPayment[]>();
  for (const p of payments) {
    const list = byItem.get(p.itemId) ?? [];
    list.push(p);
    byItem.set(p.itemId, list);
  }
  for (const list of byItem.values()) list.sort((a, b) => a.date.getTime() - b.date.getTime());

  return buckets
    .filter((b) => !b.archived)
    .map((b): BasketPlan => {
      const items = itemsByBucket[b.id] ?? [];
      const cadence = basketCadenceOf(b);
      const planned: Record<string, number> = {};
      const paid: Record<string, number> = {};
      const rows: Record<string, PlanRow[]> = {};
      let anyRecurring = false;
      // Fixed needs every item to repeat (James, 24 December 2026).
      let allRepeat = items.length > 0;
      let seasonal = cadence === 'Yearly' || cadence === 'Quarterly';
      const occupied = new Set<string>();

      for (const month of months) {
        const list: PlanRow[] = [];
        for (const item of items) {
          const detail = itemOccurrenceDetail(item, month, b);
          // A one-time item's payments all count in its own month, whenever made (paidEarly.ts, James, 30 December 2026).
          const itemMonth = oneTimeMonth(item, b);
          const recorded = (byItem.get(item.id) ?? []).filter((p) => (itemMonth ?? monthKeyOf(p.date)) === month);
          const paidSum = r2(recorded.reduce((s, p) => s + p.amount, 0));
          if (!detail && paidSum <= 0) continue;
          const currency = item.currency ?? b.currency;
          const base = { itemId: item.id, categoryId: item.categoryId ?? null, walletId: item.accountId ?? null, toWalletId: item.toAccountId ?? null };
          if (!detail) {
            // Paid in a month it had no line: it still counts, as paid.
            list.push({ ...base, key: `${item.id}@${month}`, name: item.name, due: null, amount: paidSum, paid: paidSum, paidOn: recorded.at(-1)?.date ?? null, done: true });
            paid[month] = r2((paid[month] ?? 0) + paidSum);
            continue;
          }
          if (detail.recurring) anyRecurring = true;
          else allRepeat = false;
          if (detail.frequency === 'Yearly' || detail.frequency === 'Quarterly') seasonal = true;
          const total = toDisplay(detail.planned, currency);
          // Spent bit by bit, or only if needed: no day of its own, so nothing about it is ever late (issue 34).
          const how = (item as { behaviour?: string }).behaviour;
          const dates: (Date | null)[] = how === 'bit_by_bit' || how === 'if_needed' ? [null] : detail.dates.length ? detail.dates : [detail.due];
          const each = r2(total / dates.length);
          // Payments fill the occurrences in date order; each is paid on the
          // day the running total first covers it.
          let cum = 0;
          const reached = recorded.map((p) => ({ date: p.date, upTo: (cum = r2(cum + p.amount)) }));
          let left = paidSum;
          let running = 0;
          dates.forEach((due, i) => {
            const share = Math.max(0, Math.min(each, left));
            left = r2(left - share);
            running = r2(running + share);
            const done = share >= each - 0.5;
            const paidOn = share > 0 ? (reached.find((x) => x.upTo >= running - 0.004)?.date ?? recorded.at(-1)?.date ?? null) : null;
            const name = dates.length > 1 && detail.frequency === 'Weekly' && due ? `${item.name}, week ${Math.ceil(due.getDate() / 7)}` : item.name;
            list.push({ ...base, key: `${item.id}@${month}#${i}`, name, due, amount: each, paid: r2(share), paidOn, done });
          });
          planned[month] = r2((planned[month] ?? 0) + total);
          paid[month] = r2((paid[month] ?? 0) + paidSum);
        }
        if (list.length) {
          rows[month] = list;
          occupied.add(month);
        }
      }

      const mine = items.flatMap((i) => byItem.get(i.id) ?? []).sort((a, b2) => a.date.getTime() - b2.date.getTime());
      const flow = FLOW[b.type ?? 'Expense'] ?? 'expense';
      const shape: BasketShape = cadence === 'Once' || (!anyRecurring && occupied.size <= 1 && !b.cadence) ? 'once' : !anyRecurring && items.length > 0 ? 'month_by_month' : seasonal ? 'seasonal' : 'regular';
      const fromDefault = b.defaultPaidFrom?.startsWith('account:') ? b.defaultPaidFrom.slice(8) : null;
      const firstPaid = mine[0] ? monthKeyOf(mine[0].date) : null;
      const firstPlanned = months.find((m) => occupied.has(m)) ?? null;
      return {
        id: b.id,
        name: b.name,
        description: b.description ?? '',
        flow,
        cadence,
        shape,
        incomeMode: flow === 'income' ? (mostCommon(items.map((i) => i.incomeMode)) as IncomeMode | null) ?? 'lump_sum' : null,
        // A one-time basket's date is its latest item's (James, 28 December 2026): never set by hand.
        deadline: flow !== 'savings' && shape === 'once' ? lastItemDate(items) : (b.deadline?.toDate() ?? null),
        target: b.targetAmount ?? null,
        walletId: (flow === 'income' ? mostCommon(items.map((i) => i.toAccountId ?? i.accountId)) : mostCommon(items.map((i) => i.accountId))) ?? fromDefault,
        toWalletId: flow === 'savings' ? mostCommon(items.map((i) => i.toAccountId)) : null,
        itemCount: items.length,
        planned,
        paid,
        rows,
        paidEver: r2(mine.reduce((s, p) => s + p.amount, 0)),
        payments: mine,
        firstMonth: [firstPaid, firstPlanned].filter(Boolean).sort()[0] ?? null,
        savingsPlan: flow === 'savings' ? (b.savingsPlan ?? null) : null,
        kind: flow === 'expense' || flow === 'transfer' ? (shape === 'once' ? null : (b.amountsKind ?? (shape === 'regular' && allRepeat ? 'fixed' : 'variable'))) : null,
      };
    });
}

// ---- Words ----

const OFTEN: Record<BasketCadence, string> = {
  Monthly: 'Every month',
  Weekly: 'Every week',
  Daily: 'Every day',
  Quarterly: 'Every three months',
  Yearly: 'Once a year',
  Custom: 'On its own days',
  Once: 'One time',
};

/** The line under a basket's name in the list: "Every month", "One time, by 20 Jan". */
export function basketLine(p: BasketPlan): string {
  if (p.flow === 'savings') return p.target ? `${amount(p.paidEver)} of ${amount(p.target)} saved` : p.savingsPlan?.growth === 'whenever' ? 'Whenever you can' : OFTEN[p.cadence];
  if (p.flow === 'income') return `${OFTEN[p.cadence]}, ${p.incomeMode === 'trickle' ? 'bit by bit' : 'all at once'}`;
  if (p.shape === 'month_by_month') return 'Month by month';
  if (p.shape === 'once') return p.deadline ? `One time, by ${dayMon(p.deadline)}` : 'One time';
  return OFTEN[p.cadence];
}

/** What was already set aside when the goal was made, read live from its wallet. */
export function startAmount(sp: SavingsPlan | null, wallets: BasketWallet[]): number {
  const st = sp?.start;
  if (!st) return 0;
  const balance = Math.max(0, wallets.find((w) => w.id === st.walletId)?.balance ?? 0);
  if (st.mode === 'all') return r2(balance);
  if (st.mode === 'amount') return r2(Math.min(st.value, balance));
  return r2((balance * Math.min(100, Math.max(0, st.value))) / 100);
}

/** Saved so far: what was set aside to start with, and every save since. */
export const savedOf = (p: BasketPlan, wallets: BasketWallet[] = []) => r2(startAmount(p.savingsPlan, wallets) + p.paidEver);

/** By a date: the monthly amount that still reaches the goal, from this month. */
export function monthlyToReach(target: number, saved: number, deadline: Date | null, month: string): number | null {
  if (!deadline || target <= 0) return null;
  const end = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, '0')}`;
  const [y1, m1] = month.split('-').map(Number);
  const [y2, m2] = end.split('-').map(Number);
  const months = Math.max(1, (y2 - y1) * 12 + (m2 - m1) + 1);
  return r2(Math.max(0, target - saved) / months);
}

/** The list's tag and the words after it (James, 24 December 2026: less text, the kind first). */
export function tagOf(p: BasketPlan, wallets: BasketWallet[] = []): { tag: string; detail: string } {
  if (p.flow === 'savings') {
    const saved = savedOf(p, wallets);
    const pct = p.target ? Math.min(100, Math.round((saved / p.target) * 100)) : null;
    const how = p.savingsPlan?.growth === 'whenever' ? 'Whenever you can' : OFTEN[p.cadence];
    return { tag: 'Savings', detail: p.target ? `${pct}% of ${amount(p.target)}` : saved > 0.5 ? `${amount(saved)} saved` : how };
  }
  if (p.flow === 'income') return { tag: 'Income', detail: OFTEN[p.cadence] };
  if (p.shape === 'once') return { tag: 'One time', detail: p.deadline ? `by ${dayMon(p.deadline)}` : '' };
  return { tag: p.kind === 'fixed' ? 'Fixed' : 'Variable', detail: p.shape === 'month_by_month' ? 'Month by month' : OFTEN[p.cadence] };
}

/** A marker when next month differs from this one; a one-time basket that simply ends has none. */
export function changeOf(p: BasketPlan, now: number, next: number): { next: number; up: boolean } | null {
  if (Math.abs(next - now) < 0.5) return null;
  if (p.shape === 'once' && next < 0.5) return null;
  return { next, up: next > now };
}

// ---- The list ----

export interface BasketBar {
  month: string;
  amount: number;
  current: boolean;
}

export interface BasketRow {
  id: string;
  name: string;
  flow: BasketFlow;
  shape: BasketShape;
  line: string;
  thisMonth: number;
  nextMonth: number;
  bars: BasketBar[];
  walletId: string | null;
  /** The next unpaid date, from today. */
  next: Date | null;
  /** Left to pay (or to come, or to save) this month. */
  left: number;
  /** The months it plans something in. */
  months: string[];
  /** The small tag on the list: Fixed, Variable, One time, Savings or Income. */
  tag: string;
  /** What follows the tag: "Every month", "by 30 Dec", "32% of 5 000 000". */
  detail: string;
  /** Next month differs from this one (not shown when a one-time basket simply ends). */
  change: { next: number; up: boolean } | null;
}

export interface BasketsOverview {
  count: number;
  regular: { spending: number; income: number; savings: number };
  /** One-time and yearly costs in the next six months. */
  ahead: { total: number; text: string } | null;
  /** Spending planned in each of the next six months. */
  chart: { month: string; label: string; total: number; current: boolean }[];
  rows: BasketRow[];
}

const spends = (p: BasketPlan) => p.flow === 'expense' || p.flow === 'transfer';
const FLOW_ORDER: Record<BasketFlow, number> = { expense: 0, transfer: 1, savings: 2, income: 3 };
const SHAPE_ORDER: Record<BasketShape, number> = { regular: 0, month_by_month: 1, once: 2, seasonal: 3 };

/** The Baskets page: the summary card, bigger costs ahead, six months, and a row per basket. */
export function basketsOverview(plans: BasketPlan[], now: Date, wallets: BasketWallet[] = []): BasketsOverview {
  const month = monthKeyOf(now);
  const six = monthsFrom(month, 6);
  const next = addMonths(month, 1);
  const sum = (list: BasketPlan[], m: string) => r2(list.reduce((s, p) => s + (p.planned[m] ?? 0), 0));
  const regularSpend = plans.filter((p) => spends(p) && (p.shape === 'regular' || p.shape === 'month_by_month'));
  const occasional = plans.filter((p) => spends(p) && (p.shape === 'once' || p.shape === 'seasonal'));
  const aheadParts: { name: string; month: string; amount: number }[] = [];
  for (const p of occasional)
    for (const m of six) {
      const left = r2((p.planned[m] ?? 0) - (p.paid[m] ?? 0));
      if (left > 0.5) aheadParts.push({ name: p.name, month: m, amount: left });
    }
  aheadParts.sort((a, b) => a.month.localeCompare(b.month));
  const aheadTotal = r2(aheadParts.reduce((s, a) => s + a.amount, 0));
  const named = aheadParts.slice(0, 3).map((a, i) => `${i === 0 ? a.name : a.name.charAt(0).toLowerCase() + a.name.slice(1)} in ${monthWord(a.month)}`);
  const rows = [...plans]
    .sort((a, b) => FLOW_ORDER[a.flow] - FLOW_ORDER[b.flow] || SHAPE_ORDER[a.shape] - SHAPE_ORDER[b.shape] || (b.planned[month] ?? 0) - (a.planned[month] ?? 0) || a.name.localeCompare(b.name))
    .map((p) => ({
      id: p.id,
      name: p.name,
      flow: p.flow,
      line: basketLine(p),
      thisMonth: p.planned[month] ?? 0,
      nextMonth: p.planned[next] ?? 0,
      bars: six.map((m) => ({ month: m, amount: p.planned[m] ?? 0, current: m === month })),
      shape: p.shape,
      walletId: p.walletId,
      next:
        Object.keys(p.rows)
          .filter((m) => m >= month)
          .sort()
          .flatMap((m) => p.rows[m])
          .filter((r) => !r.done && r.due && r.due.getTime() >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime())
          .map((r) => r.due as Date)
          .sort((a, b) => a.getTime() - b.getTime())[0] ?? null,
      left: r2(Math.max(0, (p.planned[month] ?? 0) - (p.paid[month] ?? 0))),
      months: Object.keys(p.planned).filter((m) => m >= month && p.planned[m] > 0.5),
      ...tagOf(p, wallets),
      change: changeOf(p, p.planned[month] ?? 0, p.planned[next] ?? 0),
    }));
  return {
    count: plans.length,
    regular: {
      spending: sum(regularSpend, month),
      income: sum(plans.filter((p) => p.flow === 'income' && p.shape !== 'once'), month),
      savings: sum(plans.filter((p) => p.flow === 'savings'), month),
    },
    ahead: aheadTotal > 0.5 ? { total: aheadTotal, text: named.join(', ') + (aheadParts.length > 3 ? ', and more' : '') } : null,
    chart: six.map((m) => ({ month: m, label: monthShort(m), total: sum(plans.filter(spends), m), current: m === month })),
    rows,
  };
}

// ---- Searching and filtering the list (the same filters as Transactions) ----

export const BASKETS_LIST_ID = 'baskets-list';
export const BASKET_DEFAULTS: ListQuery = { filters: [], advanced: null, sorts: [], search: '' };

const KIND_OPTIONS = [
  { value: 'expense', label: 'Things to pay for' },
  { value: 'income', label: 'Money coming in' },
  { value: 'savings', label: 'Savings' },
  { value: 'transfer', label: 'Moves between wallets' },
];
const OFTEN_OPTIONS = [
  { value: 'regular', label: 'Every week or month' },
  { value: 'month_by_month', label: 'Month by month' },
  { value: 'once', label: 'One time' },
  { value: 'seasonal', label: 'A few times a year' },
];

/** The fields the Baskets list filters on. Month: every month a basket plans something in. */
export function basketFields(rows: BasketRow[], wallets: BasketWallet[], now: Date): FieldDef<BasketRow>[] {
  const months = monthsFrom(monthKeyOf(now), 12);
  return [
    { id: 'kind', label: 'Kind', type: 'select', get: (r) => r.flow, options: KIND_OPTIONS },
    { id: 'often', label: 'How often', type: 'select', get: (r) => r.shape, options: OFTEN_OPTIONS },
    { id: 'month', label: 'Month', type: 'select', get: (r) => r.months, options: months.map((m) => ({ value: m, label: monthWord(m, true) })), sortable: false },
    { id: 'wallet', label: 'Wallet', type: 'select', get: (r) => r.walletId, options: wallets.filter((w) => rows.some((r) => r.walletId === w.id)).map((w) => ({ value: w.id, label: w.name })) },
    { id: 'next', label: 'Next date', type: 'date', get: (r) => r.next },
    { id: 'left', label: 'Amount left', type: 'currency', get: (r) => r.left },
    { id: 'name', label: 'Name', type: 'text', get: (r) => r.name, searchable: true },
  ];
}

/** The one month the list is filtered to ("Month is January 2027"), else null. */
export function onlyMonth(q: ListQuery): string | null {
  const rule = q.filters.find((r) => r.field === 'month' && (r.op === 'is' || r.op === 'any_of'));
  const v = rule?.value as string[] | undefined;
  return v?.length === 1 ? v[0] : null;
}

/** One month's line for a basket: "7 items, 1 to 28 January", "Every Saturday", "Due 8 January". */
export function monthLine(p: BasketPlan, month: string): string {
  const rows = p.rows[month] ?? [];
  const dated = rows.map((r) => r.due).filter((d): d is Date => Boolean(d)).sort((a, b) => a.getTime() - b.getTime());
  const word = monthWord(month);
  if (rows.length > 1 && rows.every((r) => r.itemId === rows[0].itemId) && dated.length > 1) {
    return `Every ${dated[0].toLocaleString('en-GB', { weekday: 'long' })}`;
  }
  if (dated.length === 0) return `${rows.length} ${rows.length === 1 ? 'item' : 'items'}`;
  if (rows.length === 1) return `${p.flow === 'income' ? 'Expected' : 'Due'} ${dated[0].getDate()} ${word}`;
  const first = dated[0].getDate();
  const last = dated[dated.length - 1].getDate();
  return `${rows.length} items, ${first === last ? first : `${first} to ${last}`} ${word}`;
}

// ---- Inside a basket ----

export interface BasketWallet {
  id: string;
  name: string;
  shortName: string;
  blocked: boolean;
  /** Blocked as savings, or a savings account: where savings are kept. */
  savings?: boolean;
  /** What it holds now, in the currency shown. */
  balance?: number;
}

export type StatIcon = 'paid' | 'next' | 'wallet' | 'ends' | 'usually' | 'biggest' | 'items' | 'month' | 'repeat' | 'goal' | 'started' | 'togo';

export interface BasketStat {
  icon: StatIcon;
  label: string;
  value: string;
  note: string;
}

export interface BasketPageView {
  title: string;
  line: string;
  month: string;
  /** The whole basket (one-time) or one month (everything else). */
  wholeBasket: boolean;
  card: { tone: 'brand' | 'dark'; label: string; sub: string; figure: number; share: number; line: string };
  stats: BasketStat[];
  rows: PlanRow[];
  /** Months to choose from, newest first, for "See one month". */
  months: { month: string; label: string; note: string }[];
}

const weeksBetween = (a: Date, b: Date) => Math.max(0, Math.ceil((b.getTime() - a.getTime()) / (7 * 86_400_000)));

/** Unpaid first by due date, then paid ones, latest first (design: Monthly bills). */
export function orderRows(rows: PlanRow[]): PlanRow[] {
  const t = (d: Date | null) => d?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const open = rows.filter((r) => !r.done).sort((a, b) => t(a.due) - t(b.due));
  const done = rows.filter((r) => r.done).sort((a, b) => (b.paidOn?.getTime() ?? t(b.due)) - (a.paidOn?.getTime() ?? t(a.due)));
  return [...open, ...done];
}

/** One basket's page for a month (one-time baskets always show the whole basket). */
export function basketPage(p: BasketPlan, month: string, now: Date, wallets: BasketWallet[]): BasketPageView {
  const current = monthKeyOf(now);
  const wallet = (id: string | null) => wallets.find((w) => w.id === id) ?? null;
  const wholeBasket = p.shape === 'once';
  const months = Object.keys(p.rows).sort();
  const rowsIn = wholeBasket ? months.flatMap((m) => p.rows[m]) : (p.rows[month] ?? []);
  const rows = orderRows(rowsIn);
  const planned = r2(rowsIn.reduce((s, r) => s + r.amount, 0));
  const paidSum = r2(rowsIn.reduce((s, r) => s + r.paid, 0));
  const left = r2(Math.max(0, planned - paidSum));
  const open = rows.filter((r) => !r.done);
  const paidRows = rows.filter((r) => r.done);
  const next = open.find((r) => r.due) ?? open[0] ?? null;
  const biggest = [...rowsIn].sort((a, b) => b.amount - a.amount)[0] ?? null;
  const when = (r: PlanRow | null) => (r?.due ? dayMon(r.due) : r?.paidOn ? dayMon(r.paidOn) : '');
  // Nothing left this month: the first one coming in a later month (James,
  // 27 December 2026), so a saving that starts in January says so.
  const later = next || wholeBasket ? null : (months.filter((m) => m > month).map((m) => orderRows(p.rows[m]).find((r) => !r.done && r.amount > 0.5)).find(Boolean) ?? null);
  const upcoming = next ?? later;
  const dayWords = (d: Date) => (p.flow === 'savings' || p.flow === 'income' ? `${d.toLocaleString('en-GB', { weekday: 'short' })} ${dayMon(d)}` : dayMon(d));
  const from0 = wallets.find((w) => w.id === (upcoming?.walletId ?? p.walletId));
  const nextStat: BasketStat = upcoming
    ? { icon: 'next', label: 'Next', value: amount(upcoming.amount), note: [upcoming.name, upcoming.due ? `${dayWords(upcoming.due)}${later && upcoming.due.getFullYear() !== now.getFullYear() ? ` ${upcoming.due.getFullYear()}` : ''}` : '', later && from0 ? `from ${from0.name}` : '', p.flow === 'savings' ? (p.savingsPlan?.auto ? 'taken automatically' : 'you move it') : ''].filter(Boolean).join(', ') }
    : { icon: 'next', label: 'Next', value: 'Nothing', note: wholeBasket ? 'All done' : `Nothing left in ${monthWord(month)}` };
  const before = monthsFrom(addMonths(current, -6), 6).filter((m) => (p.planned[m] ?? 0) > 0 || (p.paid[m] ?? 0) > 0);
  const usual = before.length ? r2(before.reduce((s, m) => s + (p.paid[m] ?? 0), 0) / before.length) : null;
  const usuallyStat: BasketStat = usual !== null ? { icon: 'usually', label: 'Usually', value: amount(usual), note: before.length === 1 ? 'Last month' : `A month, last ${before.length} months` } : { icon: 'usually', label: 'Usually', value: 'New', note: 'No months before this one' };
  const biggestStat: BasketStat = { icon: 'biggest', label: 'Biggest', value: biggest ? amount(biggest.amount) : '0', note: biggest ? [biggest.name, when(biggest)].filter(Boolean).join(', ') : 'No items yet' };
  const from = wallet(p.walletId);
  // A short wallet name reads whole ("Everyday"); a long one by its short name ("MTN").
  const fromStat = (label: string): BasketStat => ({ icon: 'wallet', label, value: from ? (from.name.length <= 10 ? from.name : from.shortName) : 'Not set', note: from ? (from.name.length <= 10 ? OFTEN[p.cadence] : from.name) : 'Set it on each item' });
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  let card: BasketPageView['card'];
  let stats: BasketStat[];
  const share = (a: number, b: number) => (b > 0 ? Math.min(1, a / b) : 0);

  if (p.flow === 'savings') {
    const sp = p.savingsPlan;
    const started = startAmount(sp, wallets);
    const saved = savedOf(p, wallets);
    const target = p.target ?? 0;
    const growth = sp?.growth ?? 'schedule';
    // By a date: what each month still needs; on a schedule, what is planned.
    const needed = growth === 'by_date' ? monthlyToReach(target, saved, p.deadline, current) : null;
    const perMonth = growth === 'whenever' ? 0 : (needed ?? p.planned[current] ?? p.planned[month] ?? 0);
    const toGo = r2(Math.max(0, target - saved));
    const monthsLeft = perMonth > 0 ? Math.ceil(toGo / perMonth) : null;
    const reach = monthsLeft !== null && target > 0 ? monthWord(addMonths(current, monthsLeft), true) : null;
    const sub =
      target <= 0 ? 'No goal set' : toGo <= 0.5 ? 'Goal reached' : growth === 'by_date' && p.deadline ? `By ${dayMon(p.deadline)} ${p.deadline.getFullYear()}` : growth === 'whenever' ? 'Saving whenever you can' : reach ? `Reached in ${reach}` : 'Add a monthly amount to see when';
    card = { tone: 'brand', label: 'Saved so far', sub, figure: saved, share: share(saved, target), line: target > 0 ? `${amount(saved)} of ${amount(target)}` : `${count(p.payments.length, 'save', 'saves')} so far` };
    const kept = wallet(p.toWalletId);
    const keptBalance = wallets.find((w) => w.id === p.toWalletId)?.balance;
    const below = growth === 'whenever' && sp?.floor && keptBalance !== undefined && keptBalance < sp.floor - 0.5;
    stats = [
      {
        icon: 'togo',
        label: 'To go',
        value: amount(toGo),
        note: growth === 'whenever' ? 'Whenever you can' : needed !== null ? `${amount(needed)} a month to get there` : perMonth > 0 ? `At ${amount(perMonth)} a month` : 'Nothing planned a month',
      },
      ...(started > 0.5 && sp?.start
        ? [{ icon: 'started' as const, label: 'Already set aside', value: amount(started), note: `${sp.start.mode === 'all' ? 'All of' : sp.start.mode === 'percent' ? `${sp.start.value}% of` : 'From'} ${wallet(sp.start.walletId)?.name ?? 'a wallet'}` }]
        : []),
      ...(below ? [{ icon: 'wallet' as const, label: 'Below your floor', value: amount(keptBalance!), note: `Keep at least ${amount(sp!.floor!)} in ${kept?.name ?? 'the wallet'}` }] : []),
      nextStat,
      { icon: 'wallet', label: 'Kept in', value: kept?.name ?? 'Not set', note: kept ? (kept.blocked ? 'Blocked' : 'Can be spent') : 'Choose it on each item' },
      { icon: 'wallet', label: 'Taken from', value: from?.name ?? 'Not set', note: OFTEN[p.cadence] },
      { icon: 'goal', label: 'Goal', value: target > 0 ? amount(target) : 'None', note: p.description || (p.deadline ? `By ${dayMon(p.deadline)} ${p.deadline.getFullYear()}` : 'No date') },
      { icon: 'started', label: 'Started', value: p.firstMonth ? `${monthShort(p.firstMonth)} ${p.firstMonth.slice(0, 4)}` : 'Not yet', note: p.payments.length ? count(p.payments.length, 'save so far', 'saves so far') : 'Nothing saved yet' },
    ];
  } else if (p.flow === 'income') {
    const weekly = p.cadence === 'Weekly';
    card = { tone: 'dark', label: 'Still to come', sub: open.length ? count(open.length, weekly ? 'week to go' : 'payment to come', weekly ? 'weeks to go' : 'payments to come') : 'All in', figure: left, share: share(paidSum, planned), line: `${amount(paidSum)} of ${amount(planned)} is in` };
    const best = [...p.payments].sort((a, b) => b.amount - a.amount)[0];
    stats = [
      { icon: 'paid', label: 'Came in', value: amount(paidSum), note: count(paidRows.length, weekly ? 'week' : 'payment', weekly ? 'weeks' : 'payments') },
      nextStat,
      fromStat('Goes into'),
      { icon: 'repeat', label: 'Comes in', value: p.incomeMode === 'trickle' ? 'Bit by bit' : 'All at once', note: OFTEN[p.cadence] },
      { icon: 'biggest', label: 'Best', value: best ? amount(best.amount) : '0', note: best ? dayMon(best.date) : 'Nothing in yet' },
      usuallyStat,
    ];
  } else {
    const deadline = p.deadline ?? rows.map((r) => r.due).filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const sub = !open.length ? 'All paid' : wholeBasket && deadline ? `${count(weeksBetween(now, deadline), 'week', 'weeks')} to go` : `${count(open.length, 'item', 'items')} to ${wholeBasket ? 'pay' : 'go'}`;
    card = { tone: 'brand', label: 'Left to pay', sub, figure: left, share: share(paidSum, planned), line: paidSum > 0 ? `${amount(paidSum)} of ${amount(planned)} is paid` : 'Nothing paid yet' };
    if (wholeBasket) {
      const firstMonth = months[0] ?? month;
      stats = [
        { icon: 'items', label: 'Items', value: String(rows.length), note: paidRows.length ? `${paidRows.length} paid` : 'All still to pay' },
        nextStat,
        fromStat('Paid from'),
        { icon: 'month', label: 'In the budget', value: monthWord(firstMonth), note: months.length > 1 ? `To ${monthWord(months[months.length - 1])}` : 'One time' },
        biggestStat,
        { icon: 'ends', label: 'Ends', value: deadline ? dayMon(deadline) : 'No date', note: p.description || (deadline ? 'The last day' : 'Add dates to its items') },
      ];
    } else if (p.shape === 'month_by_month') {
      stats = [
        { icon: 'paid', label: 'Paid', value: amount(paidSum), note: count(paidRows.length, 'item', 'items') },
        nextStat,
        fromStat('Paid from'),
        { icon: 'repeat', label: `In ${monthWord(addMonths(month, 1))}`, value: 'New list', note: 'It starts empty' },
        biggestStat,
        { icon: 'items', label: 'Items', value: String(rows.length), note: `Added for ${monthWord(month)}` },
      ];
    } else {
      stats = [
        { icon: 'paid', label: 'Paid', value: amount(paidSum), note: count(paidRows.length, 'item', 'items') },
        nextStat,
        fromStat('Paid from'),
        { icon: 'ends', label: 'Ends', value: p.deadline ? `${dayMon(p.deadline)} ${p.deadline.getFullYear()}` : 'No end', note: OFTEN[p.cadence] },
        usuallyStat,
        biggestStat,
      ];
    }
  }

  const line = p.shape === 'month_by_month' ? `Only for ${monthWord(month)}` : p.flow === 'savings' ? OFTEN[p.cadence] : p.shape === 'once' && p.deadline ? `One time, by ${dayMon(p.deadline)} ${p.deadline.getFullYear()}` : basketLine(p);
  const verb = p.flow === 'income' ? 'to come' : p.flow === 'savings' ? 'to save' : 'to pay';
  const pickable = Object.keys(p.rows)
    .filter((m) => m <= addMonths(current, 1) && m >= addMonths(current, -6))
    .sort()
    .reverse()
    .map((m) => {
      const pl = p.planned[m] ?? 0;
      const pd = p.paid[m] ?? 0;
      const rel = m === current ? 'This month' : m === addMonths(current, 1) ? 'Next month' : null;
      const state = pd >= pl - 0.5 && pl > 0 ? `All ${amount(pl)} ${p.flow === 'income' ? 'in' : 'paid'}` : m > current ? `${amount(pl)} ${verb}` : `${amount(Math.max(0, pl - pd))} left ${verb}`;
      return { month: m, label: monthWord(m, true), note: rel ? `${rel}, ${state.charAt(0).toLowerCase()}${state.slice(1)}` : state };
    });

  return { title: p.name, line, month, wholeBasket, card, stats, rows, months: pickable };
}

// ---- Filtering a basket's items ----

export const BASKET_ITEMS_LIST_ID = 'basket-items';

/** Status, category and wallet, as the design's "Filter items" offers. */
export function basketItemFields(rows: PlanRow[], categoryName: (id: string | null) => string, walletName: (id: string | null) => string): FieldDef<PlanRow>[] {
  const uniq = (ids: (string | null)[]) => [...new Set(ids.filter((x): x is string => Boolean(x)))];
  return [
    {
      id: 'status',
      label: 'Status',
      type: 'select',
      get: (r) => (r.done ? 'paid' : 'open'),
      options: [
        { value: 'open', label: 'Still to pay' },
        { value: 'paid', label: 'Paid' },
      ],
    },
    { id: 'category', label: 'Category', type: 'select', get: (r) => r.categoryId, options: uniq(rows.map((r) => r.categoryId)).map((id) => ({ value: id, label: categoryName(id) || 'No category' })) },
    { id: 'wallet', label: 'Wallet', type: 'select', get: (r) => r.walletId, options: uniq(rows.map((r) => r.walletId)).map((id) => ({ value: id, label: walletName(id) })) },
    { id: 'amount', label: 'Amount', type: 'currency', get: (r) => r.amount },
    { id: 'name', label: 'Name', type: 'text', get: (r) => r.name, searchable: true },
  ];
}

/** Where a row's Pay (It came in, Move) goes: New entry, filled in. Only for this month and before. */
export function basketActionHref(p: BasketPlan, r: PlanRow, now: Date): string | null {
  if (r.done) return null;
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  if (r.due && r.due.getTime() >= endOfMonth.getTime()) return null;
  const left = Math.max(0, Math.round(r.amount - r.paid));
  const q = new URLSearchParams();
  if (p.flow === 'savings' || p.flow === 'transfer') {
    q.set('type', p.flow);
    if (r.walletId) q.set('from', r.walletId);
    if (r.toWalletId) q.set('to', r.toWalletId);
  } else {
    q.set('type', p.flow);
    q.set('basket', p.id);
    q.set('item', r.itemId);
    const w = p.flow === 'income' ? (r.toWalletId ?? r.walletId) : r.walletId;
    if (w) q.set('wallet', w);
  }
  if (left > 0) q.set('amount', String(left));
  return `/new?${q.toString()}`;
}

// ---------------------------------------------------------------------------
// Skipped items, and every item across months (James, 26 December 2026): a
// skipped item stays in sight with Bring back, and a basket can be seen
// across months, not only one at a time.
// ---------------------------------------------------------------------------

export interface SkippedItem {
  itemId: string;
  name: string;
  /** What it would plan that month if it were not skipped. */
  usual: number;
}

/** The basket's items skipped in `month`, with what each would plan there. */
export function skippedIn(items: BasketItemSource[], month: string, basket: CadenceBasket | null): SkippedItem[] {
  return items
    .filter((i) => !(i as { archived?: boolean }).archived && (i.excludedMonths ?? []).includes(month))
    .map((i) => {
      const back = { ...i, excludedMonths: (i.excludedMonths ?? []).filter((m) => m !== month) };
      const detail = itemOccurrenceDetail(back, month, basket);
      return { itemId: i.id, name: i.name, usual: r2(detail?.planned ?? i.amount ?? 0) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export type MonthMark = 'paid' | 'part' | 'planned' | 'skipped' | 'none';

export interface EveryItemRow {
  itemId: string;
  name: string;
  /** Its plan in the month being looked at, or its usual amount. */
  amount: number;
  marks: { month: string; mark: MonthMark; amount: number }[];
  /** Ended before the month being looked at. */
  stopped: boolean;
}

/** Every item the basket has, with how each stood in `months` (oldest first). */
export function everyItem(plan: BasketPlan, items: BasketItemSource[], months: string[], month: string): EveryItemRow[] {
  return items
    .filter((i) => !(i as { archived?: boolean }).archived)
    .map((i) => {
      const marks = months.map((m) => {
        const rows = (plan.rows[m] ?? []).filter((r) => r.itemId === i.id);
        const planned = r2(rows.reduce((s, r) => s + r.amount, 0));
        const paid = r2(rows.reduce((s, r) => s + r.paid, 0));
        const mark: MonthMark = (i.excludedMonths ?? []).includes(m) ? 'skipped' : rows.length === 0 ? 'none' : paid >= planned - 0.5 ? 'paid' : paid > 0.5 ? 'part' : 'planned';
        return { month: m, mark, amount: mark === 'paid' || mark === 'part' ? paid : planned };
      });
      const here = marks.find((x) => x.month === month);
      const retired = (i as { retiredAfter?: string | null }).retiredAfter;
      return { itemId: i.id, name: i.name, amount: here && here.mark !== 'none' && here.mark !== 'skipped' ? here.amount : r2(i.amount ?? 0), marks, stopped: Boolean(retired && retired < month) };
    })
    .sort((a, b) => Number(a.stopped) - Number(b.stopped) || a.name.localeCompare(b.name));
}

export const MARK_WORD: Record<MonthMark, string> = { paid: 'Paid', part: 'Part paid', planned: 'Planned', skipped: 'Skipped', none: 'Not in' };

/** The latest due date among a basket's items: a one-time basket's own date (James, 28 December 2026). */
export function lastItemDate(items: { dueDate?: { toDate(): Date } | null; scheduleOverrides?: Record<string, unknown> | null }[]): Date | null {
  let last: Date | null = null;
  for (const i of items) {
    const dates = [i.dueDate?.toDate() ?? null, ...Object.values(i.scheduleOverrides ?? {}).map((x) => (x && typeof (x as { toDate?: unknown }).toDate === 'function' ? (x as { toDate(): Date }).toDate() : null))];
    for (const d of dates) if (d && (!last || d > last)) last = d;
  }
  return last;
}
