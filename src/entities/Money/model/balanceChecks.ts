// Reconcile wallets and Balance checks (design page Settings, sections 2
// and 7): counting each wallet, what each check found, and the unaccounted
// money report. The writes are Dreda's (core/shared/firestore/
// unaccountedBalance.ts). Pure, tested in test/moneyBalanceChecks.test.ts.

import { amountOfEntry } from './entry';
import { monthName } from './format';

/** A check as Dreda stores it (users/{uid}/reconciliations). */
export interface StoredCheck {
  id: string;
  performedAt: Date;
  reportedBalances: Record<string, number>;
  ledgerBalancesAtTime: Record<string, number>;
  adjustments?: Record<string, number>;
}

export interface CheckSummary {
  id: string;
  date: Date;
  /** Change to each wallet the check found: below zero is money out with no record. */
  changes: Record<string, number>;
  wallets: number;
  out: number;
  in: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const UNJUSTIFIED = 'unjustified';

export function checkSummary(c: StoredCheck): CheckSummary {
  const changes: Record<string, number> = {};
  for (const id of Object.keys(c.reportedBalances)) {
    if (id === UNJUSTIFIED) continue;
    changes[id] = r2(c.adjustments?.[id] ?? c.reportedBalances[id] - (c.ledgerBalancesAtTime[id] ?? 0));
  }
  const values = Object.values(changes);
  return {
    id: c.id,
    date: c.performedAt,
    changes,
    wallets: values.length,
    out: r2(-values.filter((v) => v < 0).reduce((s, v) => s + v, 0)),
    in: r2(values.filter((v) => v > 0).reduce((s, v) => s + v, 0)),
  };
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "3 wallets, 11 500 out, 2 000 in" */
export const checkLine = (s: CheckSummary, money: (n: number) => string) => `${count(s.wallets, 'wallet')}, ${money(s.out)} out, ${money(s.in)} in`;

// ---- Counting ----

export interface CountWallet {
  id: string;
  name: string;
  /** What Dredda expects: the balance now. */
  expected: number;
}

export interface CountRow extends CountWallet {
  /** As typed; empty is not counted. */
  counted: string;
  /** Counted less expected; null until counted. */
  gap: number | null;
}

export const countRows = (wallets: CountWallet[], typed: Record<string, string>): CountRow[] =>
  wallets.map((w) => {
    const text = typed[w.id] ?? '';
    const n = text.trim() === '' ? null : text === '0' ? 0 : amountOfEntry(text);
    return { ...w, counted: text, gap: n === null ? null : r2(n - w.expected) };
  });

export type GapChoice = 'add' | 'record';

/** "6 500 less than expected. Money went out without a record." */
export function gapWords(gap: number, money: (n: number) => string): string {
  return gap < 0 ? `${money(-gap)} less than expected. Money went out without a record.` : `${money(gap)} more than expected. Money came in without a record.`;
}

export interface CheckPlan {
  /** What to send to Dreda's reconcile: the counted balance of each wallet recorded. */
  reported: Record<string, number>;
  spending: number;
  moneyIn: number;
  /** Wallets whose missing entries the person will add instead. */
  toAdd: CountRow[];
  matching: CountRow[];
}

export function checkPlan(rows: CountRow[], choices: Record<string, GapChoice>): CheckPlan {
  const counted = rows.filter((r) => r.gap !== null);
  const differing = counted.filter((r) => Math.abs(r.gap!) >= 0.5);
  const recorded = differing.filter((r) => (choices[r.id] ?? 'record') === 'record');
  return {
    reported: Object.fromEntries(recorded.map((r) => [r.id, r2(r.expected + r.gap!)])),
    spending: r2(-recorded.filter((r) => r.gap! < 0).reduce((s, r) => s + r.gap!, 0)),
    moneyIn: r2(recorded.filter((r) => r.gap! > 0).reduce((s, r) => s + r.gap!, 0)),
    toAdd: differing.filter((r) => choices[r.id] === 'add'),
    matching: counted.filter((r) => Math.abs(r.gap!) < 0.5),
  };
}

// ---- The unaccounted money report ----

export interface UnaccountedReport {
  spending: number;
  counts: number;
  moneyIn: number;
  inCounts: number;
  biggest: { amount: number; month: string } | null;
  last: { date: Date; days: number } | null;
  /** The wallet off most often. */
  often: { walletId: string; times: number; of: number } | null;
}

/** This year's checks, added up. */
export function unaccountedReport(checks: CheckSummary[], now: Date): UnaccountedReport {
  const year = checks.filter((c) => c.date.getFullYear() === now.getFullYear());
  const biggest = year.reduce<CheckSummary | null>((b, c) => (!b || c.out > b.out ? c : b), null);
  const times = new Map<string, number>();
  for (const c of year) for (const [id, v] of Object.entries(c.changes)) if (Math.abs(v) >= 0.5) times.set(id, (times.get(id) ?? 0) + 1);
  const often = [...times].sort((a, b) => b[1] - a[1])[0];
  const latest = [...checks].sort((a, b) => b.date.getTime() - a.date.getTime())[0];
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return {
    spending: r2(year.reduce((s, c) => s + c.out, 0)),
    counts: year.length,
    moneyIn: r2(year.reduce((s, c) => s + c.in, 0)),
    inCounts: year.filter((c) => c.in >= 0.5).length,
    biggest: biggest && biggest.out >= 0.5 ? { amount: biggest.out, month: monthName(biggest.date) } : null,
    last: latest ? { date: latest.date, days: Math.round((day(now) - day(latest.date)) / 86400000) } : null,
    often: often ? { walletId: often[0], times: often[1], of: year.length } : null,
  };
}
