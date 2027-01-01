// One wallet's page (handover, Wallets page 90996, sections 2, 7 and 8):
// cash flow for each period, planned against unplanned spending, what the
// wallet pays for, how it is used, what it can cover and the latest
// balance check. Pure; tested in test/moneyWallets.test.ts.

import { balanceAt, reconciliationAdjustments, windowStatement, type WalletFlow } from '@/src/core/shared/budget/walletWindow';
import { shortMonth } from '@/src/shared/lib/dates';
import type { LedgerRow } from './ledger';

const DAY = 24 * 60 * 60 * 1000;
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const r2 = (n: number) => Math.round(n * 100) / 100;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** What a row did to this wallet's balance: money in positive. */
export function signedFor(row: LedgerRow, walletId: string): number {
  if (row.kind !== 'transfer') return row.amount;
  const moved = Math.abs(row.amount);
  return row.walletIds[0] === walletId ? -(moved + row.charge) : moved;
}

/** The rows that touched this wallet, newest first. */
export function rowsFor(rows: LedgerRow[], walletId: string): LedgerRow[] {
  return rows.filter((r) => r.walletIds.includes(walletId)).sort((a, b) => b.date.getTime() - a.date.getTime());
}

/** Rows as this wallet sees them: money moved in reads "Moved from Everyday", plus. */
export function asSeenFrom(rows: LedgerRow[], walletId: string): LedgerRow[] {
  return rows.map((r) =>
    r.kind === 'transfer' && r.walletIds[1] === walletId && r.walletIds[0] !== walletId
      ? { ...r, title: `Moved from ${r.wallet}`, amount: Math.abs(r.amount), wallet: r.toWallet }
      : r,
  );
}

/** "Left in wallet" after each row, worked back from the balance now (rows newest first). */
export function balancesAfter(rows: LedgerRow[], walletId: string, balanceNow: number): Map<string, number> {
  const out = new Map<string, number>();
  let after = balanceNow;
  for (const r of rows) {
    out.set(r.id, r2(after));
    after -= signedFor(r, walletId);
  }
  return out;
}

// ---- Cash flow ----

export type FlowPeriod = 'week' | 'month' | 'quarter' | 'year' | 'all';

export const FLOW_PERIODS: { value: FlowPeriod; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
  { value: 'all', label: 'All time' },
];

export interface FlowBar {
  label: string;
  /** Read out in full by screen readers ("Week from 18 Nov"). */
  full: string;
  moneyIn: number;
  moneyOut: number;
}

export interface CashFlow {
  period: FlowPeriod;
  range: string;
  bars: FlowBar[];
  moneyIn: number;
  moneyOut: number;
  leftOver: number;
}

interface Slot {
  from: Date;
  to: Date;
  label: string;
  full: string;
}

const dayMonth = (d: Date) => `${d.getDate()} ${LONG_MONTHS[d.getMonth()]}`;

function slotsFor(period: FlowPeriod, now: Date, since: Date | null): { slots: Slot[]; range: string } {
  const today = startOfDay(now);
  const end = addDays(today, 1);
  if (period === 'week') {
    const first = addDays(today, -6);
    const slots = Array.from({ length: 7 }, (_, i) => {
      const from = addDays(first, i);
      return { from, to: addDays(from, 1), label: WEEKDAY_SHORT[from.getDay()], full: `${WEEKDAY_SHORT[from.getDay()]} ${from.getDate()} ${shortMonth(from)}` };
    });
    const sameMonth = first.getMonth() === today.getMonth();
    const range = `${sameMonth ? first.getDate() : dayMonth(first)} to ${dayMonth(today)} ${today.getFullYear()}`;
    return { slots, range };
  }
  if (period === 'month') {
    const first = addDays(today, -27);
    const slots = Array.from({ length: 4 }, (_, i) => {
      const from = addDays(first, i * 7);
      return { from, to: i === 3 ? end : addDays(from, 7), label: `${from.getDate()} ${shortMonth(from)}`, full: `Week from ${from.getDate()} ${shortMonth(from)}` };
    });
    return { slots, range: `Last 4 weeks, ${dayMonth(first)} to ${dayMonth(today)}` };
  }
  if (period === 'quarter') {
    const q = Math.floor(today.getMonth() / 3) * 3;
    const slots = [0, 1, 2].map((i) => {
      const from = new Date(today.getFullYear(), q + i, 1);
      return { from, to: new Date(today.getFullYear(), q + i + 1, 1), label: shortMonth(from), full: LONG_MONTHS[from.getMonth()] };
    });
    return { slots, range: `${LONG_MONTHS[q]} to ${LONG_MONTHS[q + 2]} ${today.getFullYear()}` };
  }
  if (period === 'year') {
    const y = today.getFullYear();
    const slots = Array.from({ length: 12 }, (_, m) => ({
      from: new Date(y, m, 1),
      to: new Date(y, m + 1, 1),
      label: LONG_MONTHS[m].charAt(0),
      full: LONG_MONTHS[m],
    }));
    return { slots, range: `January to December ${y}` };
  }
  // All time: by quarter, from the quarter the wallet started in.
  const start = since && since < today ? since : new Date(today.getFullYear(), 0, 1);
  const slots: Slot[] = [];
  let from = new Date(start.getFullYear(), Math.floor(start.getMonth() / 3) * 3, 1);
  const manyYears = start.getFullYear() !== today.getFullYear();
  while (from < end) {
    const to = new Date(from.getFullYear(), from.getMonth() + 3, 1);
    const last = new Date(from.getFullYear(), from.getMonth() + 2, 1);
    const label = `${shortMonth(from)} to ${shortMonth(last)}${manyYears ? ` ${from.getFullYear()}` : ''}`;
    slots.push({ from, to, label, full: `${LONG_MONTHS[from.getMonth()]} to ${LONG_MONTHS[last.getMonth()]} ${from.getFullYear()}` });
    from = to;
  }
  const range = since ? `Since you added it on ${since.getDate()} ${LONG_MONTHS[since.getMonth()]} ${since.getFullYear()}` : `Since ${LONG_MONTHS[start.getMonth()]} ${start.getFullYear()}`;
  return { slots, range };
}

/** Money in and out of one wallet, transfers included, for a period. */
export function cashFlow(rows: LedgerRow[], walletId: string, period: FlowPeriod, now: Date, since: Date | null): CashFlow {
  const { slots, range } = slotsFor(period, now, since);
  const bars = slots.map((s) => ({ label: s.label, full: s.full, moneyIn: 0, moneyOut: 0 }));
  for (const r of rows) {
    const t = r.date.getTime();
    const i = slots.findIndex((s) => t >= s.from.getTime() && t < s.to.getTime());
    if (i < 0) continue;
    const v = signedFor(r, walletId);
    if (v >= 0) bars[i].moneyIn += v;
    else bars[i].moneyOut -= v;
  }
  const rounded = bars.map((b) => ({ ...b, moneyIn: r2(b.moneyIn), moneyOut: r2(b.moneyOut) }));
  const moneyIn = r2(rounded.reduce((s, b) => s + b.moneyIn, 0));
  const moneyOut = r2(rounded.reduce((s, b) => s + b.moneyOut, 0));
  return { period, range, bars: rounded, moneyIn, moneyOut, leftOver: r2(moneyIn - moneyOut) };
}

/** A tidy top for a chart's scale, with four steps (80 000 for 70 000). */
export function chartTop(most: number): { top: number; step: number } {
  if (most <= 0) return { top: 4, step: 1 };
  const rough = most / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  return { top: step * 4, step };
}

// ---- Spending over the last 4 weeks ----

const lastFourWeeks = (now: Date) => addDays(startOfDay(now), -27);
/** Money lent comes back: it is not spent. */
const isSpend = (r: LedgerRow) => r.kind === 'expense' && r.debt !== 'lent';

export interface PlannedSplit {
  total: number;
  planned: { amount: number; count: number; share: number };
  unplanned: { amount: number; count: number; share: number };
}

export function plannedSplit(rows: LedgerRow[], now: Date): PlannedSplit {
  const from = lastFourWeeks(now).getTime();
  const spent = rows.filter((r) => isSpend(r) && r.date.getTime() >= from);
  const part = (plan: 'Planned' | 'Unplanned') => {
    const these = spent.filter((r) => r.plan === plan);
    return { amount: r2(these.reduce((s, r) => s + Math.abs(r.amount), 0)), count: these.length };
  };
  const p = part('Planned');
  const u = part('Unplanned');
  const total = r2(p.amount + u.amount);
  const share = (n: number) => (total > 0 ? n / total : 0);
  return { total, planned: { ...p, share: share(p.amount) }, unplanned: { ...u, share: share(u.amount) } };
}

export interface PaysFor {
  label: string;
  amount: number;
  /** Against the biggest, 0 to 1. */
  share: number;
}

/** Spending by basket over the last 4 weeks: the three biggest, then the rest together. */
export function paysFor(rows: LedgerRow[], now: Date): PaysFor[] {
  const from = lastFourWeeks(now).getTime();
  const by = new Map<string, number>();
  for (const r of rows) {
    if (!isSpend(r) || r.date.getTime() < from) continue;
    by.set(r.basket, (by.get(r.basket) ?? 0) + Math.abs(r.amount));
  }
  const sorted = [...by.entries()].map(([label, amount]) => ({ label, amount: r2(amount) })).sort((a, b) => b.amount - a.amount);
  const top = sorted.length > 4 ? [...sorted.slice(0, 3), { label: 'Everything else', amount: r2(sorted.slice(3).reduce((s, x) => s + x.amount, 0)) }] : sorted;
  const most = Math.max(1, ...top.map((x) => x.amount));
  return top.map((x) => ({ ...x, share: x.amount / most }));
}

export interface HowYouUse {
  /** "5 times a week", "3 times in 4 weeks" or "Not yet". */
  often: string;
  entries: number;
  average: number;
  unplannedMonthly: number;
  neededMonthly: number;
  /** How many months the two monthly figures average. */
  months: number;
}

/** The three months before this one that the wallet existed in (at least this month). */
function pastMonths(now: Date, since: Date | null): { from: Date; to: Date }[] {
  const out: { from: Date; to: Date }[] = [];
  for (let i = 3; i >= 1; i--) {
    const from = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const to = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    if (!since || to > since) out.push({ from, to });
  }
  return out.length > 0 ? out : [{ from: new Date(now.getFullYear(), now.getMonth(), 1), to: addDays(startOfDay(now), 1) }];
}

export function howYouUse(rows: LedgerRow[], now: Date, since: Date | null): HowYouUse {
  const from = lastFourWeeks(now).getTime();
  const spent = rows.filter((r) => isSpend(r) && r.date.getTime() >= from);
  const entries = spent.length;
  const total = spent.reduce((s, r) => s + Math.abs(r.amount), 0);
  const perWeek = entries / 4;
  const often = entries === 0 ? 'Not yet' : perWeek >= 1 ? `${Math.round(perWeek)} ${Math.round(perWeek) === 1 ? 'time' : 'times'} a week` : `${entries} ${entries === 1 ? 'time' : 'times'} in 4 weeks`;
  const months = pastMonths(now, since);
  const inMonths = (plan: 'Planned' | 'Unplanned') =>
    months.reduce((sum, m) => sum + rows.filter((r) => isSpend(r) && r.plan === plan && r.date >= m.from && r.date < m.to).reduce((s, r) => s + Math.abs(r.amount), 0), 0);
  return {
    often,
    entries,
    average: entries > 0 ? Math.round(total / entries) : 0,
    unplannedMonthly: Math.round(inMonths('Unplanned') / months.length),
    neededMonthly: Math.round(inMonths('Planned') / months.length),
    months: months.length,
  };
}

// ---- What it can cover ----

export interface DuePayment {
  /** itemId@month, as the month budget keys it. */
  key: string;
  bucketId: string;
  name: string;
  basket: string;
  due: Date | null;
  amount: number;
}

export interface Cover {
  /** What this month's unpaid payments from the wallet still need. */
  needed: number;
  count: number;
  /** The last due date, for "4 payments until Wed 30 Dec". */
  until: Date | null;
  /** Needed less what can be spent, when short. */
  missing: number;
  /** The first due date the money cannot reach. */
  by: Date | null;
}

export function coverOf(spendable: number, payments: DuePayment[]): Cover {
  const sorted = [...payments].sort((a, b) => (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity));
  let running = 0;
  let by: Date | null = null;
  for (const p of sorted) {
    running += p.amount;
    if (!by && running > spendable + 0.5) by = p.due ?? null;
  }
  const needed = r2(running);
  const dated = sorted.filter((p) => p.due);
  return {
    needed,
    count: sorted.length,
    until: dated.length ? dated[dated.length - 1].due : null,
    missing: r2(Math.max(0, needed - spendable)),
    by,
  };
}

// ---- The latest balance check ----

export interface CheckDoc {
  performedAt: Date;
  reportedBalances: Record<string, number>;
  ledgerBalancesAtTime: Record<string, number>;
  adjustments?: Record<string, number>;
  windowFrom?: Date | null;
  windowTo?: Date | null;
}

export interface BalanceCheckView {
  from: Date;
  to: Date;
  opening: number;
  moneyIn: number;
  moneyOut: number;
  should: number;
  counted: number;
  /** Counted less should: negative when the wallet held less. */
  gap: number;
  status: 'matched' | 'explained' | 'off';
}

/** The newest check that counted this wallet, as a statement for its window. */
export function latestCheck(checks: CheckDoc[], rows: LedgerRow[], walletId: string, balanceNow: number): BalanceCheckView | null {
  const mine = checks.filter((c) => walletId in (c.reportedBalances ?? {})).sort((a, b) => b.performedAt.getTime() - a.performedAt.getTime());
  const check = mine[0];
  if (!check) return null;
  const to = check.windowTo ?? check.performedAt;
  const from = check.windowFrom ?? new Date(to.getFullYear(), to.getMonth(), 1);
  const flows: WalletFlow[] = rows.map((r) => ({ date: r.date, amount: signedFor(r, walletId) }));
  const adjustments = reconciliationAdjustments(checks, walletId);
  // The check's own change is what it found, so leave it out of what should be there.
  const others = adjustments.filter((a) => a.at.getTime() !== check.performedAt.getTime());
  const statement = windowStatement(balanceNow, flows, others, { from, to });
  const opening = r2(balanceAt(balanceNow, flows, adjustments, new Date(from.getTime() - 1)));
  const should = r2(opening + statement.moneyIn - statement.moneyOut);
  const counted = check.reportedBalances[walletId];
  const gap = r2(counted - should);
  const explained = Boolean(check.adjustments && walletId in check.adjustments);
  return {
    from,
    to,
    opening,
    moneyIn: statement.moneyIn,
    moneyOut: statement.moneyOut,
    should,
    counted,
    gap,
    status: Math.abs(gap) < 0.5 ? 'matched' : explained ? 'explained' : 'off',
  };
}

/** "1 to 15 December", or across months "28 November to 4 December". */
export function windowLabel(from: Date, to: Date): string {
  return from.getMonth() === to.getMonth() ? `${from.getDate()} to ${dayMonth(to)}` : `${dayMonth(from)} to ${dayMonth(to)}`;
}

export const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY);
