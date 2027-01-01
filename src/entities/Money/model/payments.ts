// The Payments calendar (design page Payments calendar): everything that
// falls due in a month, from baskets and debts, what is paid, and which
// payments the money already in each wallet covers. The plan itself is
// Dreda's month budget and debt schedule. Pure; tested in
// test/moneyPayments.test.ts.

import { addMonths, monthKeyOf, type ItemMonth, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { FieldDef, ListQuery } from '@/src/core/shared/listQuery/engine';
import { dayKeyOf } from './basketForm';
import { monthWord } from './baskets';
import { debtView, type DebtSource } from './debts';
import { investmentView, type InvestmentSource } from './investments';
import { amount as say, shortDay } from './format';
import { spendableOf, type HomeWallet } from './home';

/** The basket Dreda keeps its debts' budget lines in (core debtSchedule.ts). */
const REPAYMENTS_BASKET = 'debt-repayments';
/** Money that cannot be traced to a wallet (core refs.ts UNJUSTIFIED_WALLET_ID). */
/** Unexplained money of a wallet pays too: it was spent before the count (model/entry.ts). */
export interface PayGap {
  id: string;
  name: string;
  /** What is missing. */
  missing: number;
}

export interface PlannedPayment {
  key: string;
  /** A basket expense, money to move or save, or a debt repayment. */
  kind: 'item' | 'move' | 'debt';
  name: string;
  /** "Monthly bills", "Debt repayment". */
  group: string;
  bucketId: string | null;
  itemId: string | null;
  debtId: string | null;
  scheduledId: string | null;
  month: string;
  /** Null for spending with no set day (it only counts as paid). */
  date: Date | null;
  /** Still to pay, or what was paid. */
  amount: number;
  paid: boolean;
  overdue: boolean;
  walletId: string | null;
  recurring: boolean;
  categoryId: string | null;
  /** The item's whole month, for closing and moving it. */
  item: { available: number; actual: number; occurrences: number } | null;
  /** It can be moved to another date. */
  canMove: boolean;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** One item's month as payments: what is paid and what is left of each day it falls due. */
function fromItem(i: ItemMonth, now: Date): PlannedPayment[] {
  if (i.type === 'Income' || i.bucketId === REPAYMENTS_BASKET) return [];
  const actual = Math.max(0, i.actual);
  const current = monthKeyOf(now);
  const base = {
    kind: i.type === 'Expense' ? ('item' as const) : ('move' as const),
    name: i.name,
    group: i.bucketName,
    bucketId: i.bucketId,
    itemId: i.itemId,
    debtId: null,
    scheduledId: null,
    month: i.month,
    walletId: i.accountId,
    recurring: i.recurring,
    categoryId: i.categoryId,
    item: { available: i.available, actual, occurrences: i.dueDates.length },
  };
  const paid = (key: string, date: Date | null, amount: number): PlannedPayment => ({ ...base, key, date, amount: r2(amount), paid: true, overdue: false, canMove: false });
  if (!i.dueDates.length) return i.type === 'Expense' && actual > 0.5 ? [paid(`${i.key}-paid`, null, actual)] : [];

  const dates = [...i.dueDates].sort((a, b) => a.getTime() - b.getTime());
  const unit = i.available / dates.length;
  const open = !i.archived && !i.closed;
  const out: PlannedPayment[] = [];
  let left = actual;
  dates.forEach((date, n) => {
    // Anything paid past the plan belongs to the last one.
    const part = n === dates.length - 1 ? left : Math.min(unit, left);
    left = r2(left - part);
    if (part > 0.5) out.push(paid(`${i.key}-${n}-paid`, date, part));
    const due = r2(unit - part);
    if (open && due > 0.5)
      out.push({
        ...base,
        key: `${i.key}-${n}`,
        date,
        amount: due,
        paid: false,
        // A repeating payment left unpaid in a month that is over was missed: the next month has its own.
        overdue: date < startOfDay(now) && (i.month === current || !i.recurring),
        canMove: dates.length === 1 && i.month >= current,
      });
  });
  return out;
}

/** What you owe: each repayment due in the month, and those already made in it. */
function fromDebt(d: DebtSource, month: string, now: Date): PlannedPayment[] {
  if (d.side !== 'owe') return [];
  const v = debtView(d, now);
  const base = { kind: 'debt' as const, name: d.name, group: 'Debt repayment', bucketId: null, itemId: null, debtId: d.id, month, recurring: false, categoryId: null, item: null };
  const firstOfPlan = v.due.find((e) => !e.scheduledId);
  const carried = month === monthKeyOf(now);
  return [
    ...d.repayments.filter((r) => monthKeyOf(r.date) === month).map((r): PlannedPayment => ({ ...base, key: `repaid-${r.id}`, scheduledId: null, date: r.date, amount: r.amount, paid: true, overdue: false, walletId: r.walletId, canMove: false })),
    // One missed in an earlier month is still owed, so this month shows it too.
    ...v.due
      .filter((e) => monthKeyOf(e.date) === month || (carried && e.overdue))
      .map((e): PlannedPayment => ({ ...base, key: `debt-${d.id}-${e.key}`, scheduledId: e.scheduledId, date: e.date, amount: e.amount, paid: false, overdue: e.overdue, walletId: e.walletId, canMove: Boolean(e.scheduledId) || e === firstOfPlan })),
  ];
}

const byDate = (a: PlannedPayment, b: PlannedPayment) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity) || a.name.localeCompare(b.name);

/** Everything due or paid in a month, soonest first. */
export function paymentsOf(budget: MonthBudget, debts: DebtSource[], now: Date): PlannedPayment[] {
  return [...budget.items.flatMap((i) => fromItem(i, now)), ...debts.flatMap((d) => fromDebt(d, budget.month, now))].sort(byDate);
}

export const unpaid = (list: PlannedPayment[]) => list.filter((p) => !p.paid);
export const sumOf = (list: PlannedPayment[]) => r2(list.reduce((s, p) => s + p.amount, 0));

export interface PaymentsSummary {
  /** Still to pay. What is overdue is its own figure, not in this one. */
  left: number;
  paid: number;
  overdue: number;
  count: number;
  /** "7 payments left in December" */
  line: string;
  /** "1 overdue, 6 to come" */
  split: string;
}

export function paymentsSummary(list: PlannedPayment[], month: string, all: PlannedPayment[] = list): PaymentsSummary {
  const open = unpaid(list);
  const late = open.filter((p) => p.overdue);
  const total = unpaid(all).length;
  const word = monthWord(month);
  const line = open.length < total ? `${open.length} of ${total} payments left in ${word}` : total === 0 ? `Nothing left to pay in ${word}` : `${total} ${total === 1 ? 'payment' : 'payments'} left in ${word}`;
  return {
    left: sumOf(open.filter((p) => !p.overdue)),
    paid: sumOf(list.filter((p) => p.paid && p.kind !== 'move')),
    overdue: sumOf(late),
    count: open.length,
    line,
    split: [late.length ? `${late.length} overdue` : '', open.length > late.length || !late.length ? `${open.length - late.length} to come` : ''].filter(Boolean).join(', '),
  };
}

export interface PaymentSection {
  key: string;
  title: string;
  total: number;
  rows: PlannedPayment[];
}

/** Overdue first, then this week (to Sunday), then the rest of the month. */
export function paymentSections(list: PlannedPayment[], month: string, now: Date): PaymentSection[] {
  const current = monthKeyOf(now);
  const word = monthWord(month);
  const today = startOfDay(now);
  const nextMonday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (8 - (today.getDay() || 7)));
  const open = unpaid(list);
  const coming = open.filter((p) => !p.overdue);
  const week = month === current ? coming.filter((p) => p.date! < nextMonday) : [];
  const rest = coming.filter((p) => !week.includes(p));
  const restTitle = month === current ? (week.length ? `Later in ${word}` : `To come in ${word}`) : month < current ? `Not paid in ${word}` : `In ${word}`;
  return [
    { key: 'overdue', title: 'Overdue', rows: open.filter((p) => p.overdue) },
    { key: 'week', title: 'This week', rows: week },
    { key: 'later', title: restTitle, rows: rest },
  ]
    .filter((s) => s.rows.length)
    .map((s) => ({ ...s, total: sumOf(s.rows) }));
}

export type PaymentMark = 'due' | 'overdue' | 'paid';
/** Anything with a day on the calendar: a payment or a return. */
type Marked = Pick<PlannedPayment, 'date' | 'paid' | 'overdue'>;

/** Calendar dots: black where something is overdue, red where one is due, grey once all are paid. */
export function paymentMarks(list: Marked[], month: string): Map<number, PaymentMark> {
  const rank = { paid: 0, due: 1, overdue: 2 };
  const marks = new Map<number, PaymentMark>();
  for (const p of list) {
    if (!p.date || monthKeyOf(p.date) !== month) continue;
    const mark: PaymentMark = p.paid ? 'paid' : p.overdue ? 'overdue' : 'due';
    const day = p.date.getDate();
    const had = marks.get(day);
    if (!had || rank[mark] > rank[had]) marks.set(day, mark);
  }
  return marks;
}

/** What was due or paid on one day of the month. */
export const onDay = <T extends Marked>(list: T[], month: string, day: number): T[] => list.filter((p) => p.date && monthKeyOf(p.date) === month && p.date.getDate() === day);

/** "Overdue by 3 days" */
export function lateWords(p: PlannedPayment, now: Date): string {
  const days = Math.round((startOfDay(now).getTime() - startOfDay(p.date!).getTime()) / 86_400_000);
  return `Overdue by ${days} ${days === 1 ? 'day' : 'days'}`;
}

// ---- Ready to pay ----

export interface ReadyRow {
  payment: PlannedPayment;
  walletId: string | null;
  /** How much the wallet is missing; 0 when it covers it. */
  short: number;
}

export interface ReadyPlan {
  ready: ReadyRow[];
  notCovered: ReadyRow[];
}

/**
 * Which payments the money already in each wallet covers, the soonest
 * first. One that does not fit waits; smaller ones after it can still fit.
 * `chosen` is a wallet picked for a payment in place of its own. Money to
 * move between wallets is left out: it is recorded on Money to move.
 */
export function readyPlan(list: PlannedPayment[], wallets: HomeWallet[], chosen: Record<string, string> = {}, gaps: PayGap[] = []): ReadyPlan {
  const left = new Map([...wallets.map((w) => [w.id, spendableOf(w)] as const), ...gaps.map((g) => [g.id, g.missing] as const)]);
  const plan: ReadyPlan = { ready: [], notCovered: [] };
  for (const payment of unpaid(list).filter((p) => p.kind !== 'move').sort(byDate)) {
    const walletId = chosen[payment.key] ?? payment.walletId;
    const have = walletId ? (left.get(walletId) ?? 0) : 0;
    const short = r2(Math.max(0, payment.amount - have));
    if (short > 0.004) {
      plan.notCovered.push({ payment, walletId, short });
      continue;
    }
    if (walletId) left.set(walletId, r2(have - payment.amount));
    plan.ready.push({ payment, walletId, short: 0 });
  }
  return plan;
}

export interface WalletUse {
  walletId: string;
  amount: number;
  /** What the wallet holds once they are paid; null for unexplained money. */
  after: number | null;
}

/** How much comes out of each wallet, and what it has left. */
export function walletUses(rows: ReadyRow[], wallets: HomeWallet[]): WalletUse[] {
  const out = new Map<string, number>();
  for (const r of rows) if (r.walletId) out.set(r.walletId, r2((out.get(r.walletId) ?? 0) + r.payment.amount));
  return [...out].map(([walletId, n]) => {
    const w = wallets.find((x) => x.id === walletId);
    return { walletId, amount: n, after: w ? r2(w.balance - n) : null };
  });
}

/** The wallet that can best spare what a payment is missing, after its own payments. */
export function coverFrom(row: ReadyRow, plan: ReadyPlan, wallets: HomeWallet[]): HomeWallet | null {
  const spare = (w: HomeWallet) => spendableOf(w) - sumOf(plan.ready.filter((r) => r.walletId === w.id).map((r) => r.payment));
  const best = wallets.filter((w) => w.id !== row.walletId).sort((a, b) => spare(b) - spare(a))[0];
  return best && row.short > 0 && spare(best) >= row.short ? best : null;
}

// ---- Moving and closing one ----

/** The day Postpone starts on: a week after it was due, or a week from today when that has gone. */
export function laterDay(p: PlannedPayment, now: Date): Date {
  const from = p.date! < startOfDay(now) ? startOfDay(now) : p.date!;
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7);
}

/** What moving it does to the plan. */
export function moveWords(p: PlannedPayment, to: Date): string {
  const target = monthKeyOf(to);
  if (p.kind === 'debt') return `Only this repayment moves to ${shortDay(to)}. What you owe stays the same.`;
  if (target === p.month) return `It stays in ${p.group} for ${monthWord(p.month)}.${p.recurring ? ` ${monthWord(addMonths(p.month, 1))} is not changed.` : ''}`;
  const word = monthWord(target);
  return `Moving it to ${word} takes ${say(p.amount)} out of ${monthWord(p.month)} and adds it to ${word} in ${p.group}.`;
}

/** Why it cannot move to that day, or null. */
export function moveProblem(p: PlannedPayment, to: Date): string | null {
  if (startOfDay(to).getTime() === startOfDay(p.date!).getTime()) return 'Choose another day.';
  if (p.kind !== 'debt' && monthKeyOf(to) !== p.month && (p.item?.actual ?? 0) > 0.5) return `Part of it is paid in ${monthWord(p.month)}. Choose a day in ${monthWord(p.month)}, or close it.`;
  return null;
}

// ---- Filter ----

export const PAYMENTS_LIST_ID = 'payments-list';
export const PAYMENTS_DEFAULTS: ListQuery = { filters: [], advanced: null, sorts: [{ id: 'date', field: 'date', dir: 'asc' }], search: '' };

export function paymentFields(list: PlannedPayment[], walletName: (id: string | null) => string): FieldDef<PlannedPayment>[] {
  const wallets = [...new Set(list.map((p) => p.walletId).filter((x): x is string => Boolean(x)))];
  const groups = [...new Set(list.map((p) => p.group))].sort();
  return [
    { id: 'wallet', label: 'Wallet', type: 'select', get: (p) => p.walletId, options: wallets.map((w) => ({ value: w, label: walletName(w) })) },
    { id: 'group', label: 'Basket or debt', type: 'select', get: (p) => p.group, options: groups.map((g) => ({ value: g, label: g })) },
    { id: 'amount', label: 'Amount', type: 'currency', get: (p) => p.amount },
    { id: 'date', label: 'Due date', type: 'date', get: (p) => p.date, directions: { asc: 'Soonest first', desc: 'Latest first' } },
    { id: 'name', label: 'Name', type: 'text', get: (p) => p.name, searchable: true },
  ];
}

/** Where Pay goes: the expense, repayment or move, already filled in. Only for this month's. */
export function payLink(p: PlannedPayment): string {
  if (p.kind === 'move') return '/budget/moves';
  const q = new URLSearchParams(p.kind === 'debt' ? { type: 'debt', debt: p.debtId! } : { type: 'expense', basket: p.bucketId!, item: p.itemId! });
  q.set('amount', String(Math.round(p.amount * 100) / 100));
  if (p.walletId) q.set('wallet', p.walletId);
  return `/new?${q.toString()}`;
}

/** A return expected from an investment in the month, or one received in it.
 *  Money coming in, so it stays out of what is still to pay. */
export interface MonthReturn {
  key: string;
  investmentId: string;
  name: string;
  date: Date;
  amount: number;
  walletId: string | null;
  /** Received; named like a payment's so the calendar marks both alike. */
  paid: boolean;
  overdue: boolean;
  /** The money put in coming back, not a return on it. */
  capital: boolean;
}

/** Returns due in the month (a late one is carried into the current month,
 *  like a missed debt repayment) and those received in it, soonest first. */
export function returnsOf(sources: InvestmentSource[], month: string, now: Date): MonthReturn[] {
  const carried = month === monthKeyOf(now);
  const out: MonthReturn[] = [];
  for (const s of sources) {
    for (const e of s.entries) {
      if (e.part !== 'return' || e.amount <= 0.004 || monthKeyOf(e.date) !== month) continue;
      out.push({ key: `got-${e.id}`, investmentId: s.id, name: s.name, date: e.date, amount: e.amount, walletId: e.walletId || null, paid: true, overdue: false, capital: false });
    }
    if (s.closed) continue;
    for (const r of investmentView(s, now).due) {
      if (monthKeyOf(r.date) !== month && !(carried && r.overdue)) continue;
      out.push({ key: `return-${s.id}-${r.key}`, investmentId: s.id, name: s.name, date: r.date, amount: r.amount, walletId: r.walletId, paid: false, overdue: r.overdue, capital: r.capital });
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime() || a.name.localeCompare(b.name));
}

/** "Return late by 3 days" */
export function returnLateWords(r: MonthReturn, now: Date): string {
  const days = Math.round((startOfDay(now).getTime() - startOfDay(r.date).getTime()) / 86_400_000);
  return `Late by ${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Record a return: New entry fills in this one, on its own due day. */
export const returnLink = (r: MonthReturn) => (r.capital ? `/investments/${encodeURIComponent(r.investmentId)}` : `/new?type=income&investment=${encodeURIComponent(r.investmentId)}&due=${dayKeyOf(r.date)}`);
