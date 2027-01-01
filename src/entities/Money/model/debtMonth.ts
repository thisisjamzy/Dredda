// The Debt repayments basket for one month (issue 26, James, 27 December
// 2026): each debt's repayments budgeted in the month, what was paid, and
// what looks wrong with the plan, so a wrong month total can be traced line
// by line. Pure; tested in test/moneyDebtMonth.test.ts.

import type { ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { debtView, type DebtSource } from './debts';

export const DEBT_BASKET_ID = 'debt-repayments';

export interface DebtMonthLine {
  itemId: string;
  name: string;
  due: Date | null;
  planned: number;
  paid: number;
  walletId: string | null;
  /** The debt's planned repayment behind the line, when it can be changed from here. */
  scheduledId: string | null;
}

export type DebtFlag = 'closed' | 'more_than_left' | 'twice';

export interface DebtMonthGroup {
  /** Null when the line's debt is no longer found. */
  debtId: string | null;
  name: string;
  lines: DebtMonthLine[];
  planned: number;
  paid: number;
  /** What is left to pay on the debt today. */
  left: number | null;
  flags: DebtFlag[];
  /**
   * Unpaid lines nothing plans any more (James, 29 December 2026): every
   * unpaid line of a debt paid off, closed or deleted, and lines its debt no
   * longer lists. Lines of 0 are here too, and never shown.
   */
  leftovers: string[];
}

export interface DebtMonth {
  groups: DebtMonthGroup[];
  planned: number;
  paid: number;
  /** How much of the month's total the flags question. */
  doubtful: number;
  /** Every debt's leftover lines, to take out in one go. */
  leftovers: { debtId: string | null; itemIds: string[] }[];
  /** Money lent this month. The budget counts it with Debt repayments, so the page says so. */
  lent: number;
}

export const FLAG_WORD: Record<DebtFlag, string> = {
  closed: 'This debt is paid off or closed, but a repayment is still planned',
  more_than_left: 'More is planned than is left to pay on it',
  twice: 'More than one repayment this month',
};

// The debt a line belongs to: the debt stored on the line when known (an older line's id may not name it), else its id.
const debtOf = (itemId: string, debts: DebtSource[], owners?: ReadonlyMap<string, string>) => {
  const owner = owners?.get(itemId);
  return debts.find((d) => (owner ? d.id === owner : itemId.startsWith(`debt_${d.id}_`))) ?? null;
};

export function debtMonth(items: ItemMonth[], debts: DebtSource[], now: Date, owners?: ReadonlyMap<string, string>): DebtMonth {
  const mine = items.filter((i) => i.bucketId === DEBT_BASKET_ID && !i.archived);
  const byDebt = new Map<string, DebtMonthGroup>();
  let lent = 0;
  for (const i of mine) {
    const debt = debtOf(i.itemId, debts, owners);
    // Money you lent is on its own debt's page: it is not a repayment of yours.
    if (debt?.side === 'owed' && i.itemId.includes('_paid_')) {
      lent += i.actual;
      continue;
    }
    const key = debt?.id ?? `?${i.itemId}`;
    let g = byDebt.get(key);
    if (!g) {
      const view = debt ? debtView(debt, now) : null;
      g = { debtId: debt?.id ?? null, name: debt?.name ?? i.name, lines: [], planned: 0, paid: 0, left: view ? view.left : null, flags: [], leftovers: [] };
      byDebt.set(key, g);
    }
    const scheduled = debt?.scheduled.find((s) => `debt_${debt.id}_${s.id}` === i.itemId && !s.recorded) ?? null;
    const unpaid = i.actual < 0.5;
    const ended = g.left !== null && g.left <= 0.5;
    // Lines read from the plan (the repeating plan's, "_r<day>"; a recorded repayment's, "_paid_") are not leftovers.
    const fromPlan = /_r\d{8}$|_paid_/.test(i.itemId);
    if (unpaid && (!debt || ended || (!scheduled && !fromPlan) || i.planned < 0.5)) g.leftovers.push(i.itemId);
    if (unpaid && i.planned < 0.5) continue;
    g.lines.push({ itemId: i.itemId, name: i.name, due: i.due, planned: i.planned, paid: i.actual, walletId: i.accountId, scheduledId: scheduled?.id ?? null });
    g.planned += i.planned;
    g.paid += i.actual;
  }
  const all = [...byDebt.values()];
  const leftovers = all.filter((g) => g.leftovers.length).map((g) => ({ debtId: g.debtId, itemIds: g.leftovers }));
  const groups = all.filter((g) => g.lines.length);
  let doubtful = 0;
  for (const g of groups) {
    g.lines.sort((a, b) => (a.due?.getTime() ?? 0) - (b.due?.getTime() ?? 0));
    const toPay = Math.max(0, g.planned - g.paid);
    if (g.left !== null && g.left <= 0.5 && toPay > 0.5) g.flags.push('closed');
    else if (g.left !== null && toPay > g.left + 0.5) g.flags.push('more_than_left');
    if (g.lines.length > 1) g.flags.push('twice');
    if (g.flags.includes('closed')) doubtful += toPay;
    else if (g.flags.includes('more_than_left') && g.left !== null) doubtful += toPay - g.left;
  }
  groups.sort((a, b) => b.planned - a.planned);
  return { groups, planned: groups.reduce((s, g) => s + g.planned, 0), paid: groups.reduce((s, g) => s + g.paid, 0), doubtful, leftovers, lent };
}

/** One debt's plan from today: its next repayments and the day the plan clears it. */
export interface DebtAhead {
  id: string;
  name: string;
  left: number;
  next: { date: Date; amount: number }[];
  /** Repayments after the ones listed. */
  more: number;
  clearsOn: Date | null;
}

/**
 * The debt action plan (James, 28 December 2026): every open debt you owe,
 * soonest repayment first, with its next `count` repayments and when it is
 * cleared. Debts with no plan come last.
 */
export function debtsAhead(debts: DebtSource[], now: Date, count = 4): DebtAhead[] {
  return debts
    .map((d) => debtView(d, now))
    .filter((v) => v.open && v.side === 'owe')
    .map((v) => ({ id: v.id, name: v.name, left: v.left, next: v.due.slice(0, count).map((x) => ({ date: x.date, amount: x.amount })), more: Math.max(0, v.due.length - count), clearsOn: v.clearsOn }))
    .sort((a, b) => (a.next[0]?.date.getTime() ?? Infinity) - (b.next[0]?.date.getTime() ?? Infinity));
}

/** Each Debt repayments line's debt, as stored on the line. */
export function ownersOf(items: Record<string, { id: string }[]>): Map<string, string> {
  return new Map((items[DEBT_BASKET_ID] ?? []).flatMap((i) => {
    const debtId = (i as { debtId?: string | null }).debtId;
    return debtId ? [[i.id, debtId] as [string, string]] : [];
  }));
}
