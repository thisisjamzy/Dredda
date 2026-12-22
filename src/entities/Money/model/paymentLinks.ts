// Which payment paid for which plan (James, 22 December 2026). A repayment
// recorded on the debt, or an entry typed in New entry, can leave a planned
// item looking unpaid. Here: which planned repayment a new one answers, and
// which recorded payments look like the ones a plan is waiting for. Nothing
// is linked by this file: the page offers, the person confirms.
// Pure; tested in test/moneyPaymentLinks.test.ts.

import { isDebtKey } from '@/src/core/shared/budget/funding';
import type { ItemMonth, MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { LedgerTx } from '@/src/core/viewmodels/plans/ledgerInputs';

const REPAYMENTS = 'debt-repayments';
const DAY = 86_400_000;
const near = (a: number, b: number) => Math.abs(a - b) <= 0.5;

/** The planned repayment a new one answers: in the same month, the one for that amount, else the closest day. */
export function plannedRepaymentFor<T extends { id: string; date: Date; amount: number | null; recorded: boolean }>(scheduled: T[], amount: number, on: Date): T | null {
  const open = scheduled.filter((s) => !s.recorded && s.date.getFullYear() === on.getFullYear() && s.date.getMonth() === on.getMonth());
  const far = (s: T) => Math.abs(s.date.getTime() - on.getTime());
  return open.sort((a, b) => Number(near(b.amount ?? -1, amount)) - Number(near(a.amount ?? -1, amount)) || far(a) - far(b))[0] ?? null;
}

export interface PaymentMatch {
  /** The payment. */
  id: string;
  name: string;
  date: Date;
  amount: number;
  walletId: string;
  /** The planned item it looks like it paid. */
  itemId: string;
  bucketId: string;
  itemName: string;
  basket: string;
  /** Why it is offered. */
  why: string;
  score: number;
}

const MONTHS = new Set(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']);
const FILLER = new Set(['the', 'and', 'for', 'from', 'payment', 'paid', 'repayment', 'pay']);
const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2 && !MONTHS.has(w) && !FILLER.has(w));

function alike(item: string, payment: string): boolean {
  const wanted = [...new Set(words(item))];
  const said = new Set(words(payment));
  const shared = wanted.filter((w) => said.has(w)).length;
  return shared > 0 && shared >= wanted.length / 2;
}

const isRepaymentOf = (item: ItemMonth, debtId: string) => item.bucketId === REPAYMENTS && item.itemId.startsWith(`debt_${debtId}_`);

/** How much a payment looks like the one an item waits for; null when it cannot be. */
function look(item: ItemMonth, t: LedgerTx): { score: number; why: string } | null {
  if (t.type === 'Income' || t.direction !== 'Outflow') return null;
  // A loan's part counts already, and one Dredda marked itself (no source) was a choice.
  const missed = t.fundingLineId === null && Boolean(t.fundingSource) && item.funding.some((f) => !isDebtKey(f.lineId));
  if (t.bucketItem) return t.bucketItem.itemId === item.itemId && missed ? { score: 20, why: 'Paid for it, but marked as not from an income' } : null;
  if (t.linkedDebtId) return isRepaymentOf(item, t.linkedDebtId) ? { score: 10, why: 'A repayment of the same debt' } : { score: 0, why: '' };
  const name = alike(item.name, t.description ?? '');
  const amount = near(t.amount, item.planned) || near(t.amount, item.planned - item.actual);
  const wallet = Boolean(item.accountId) && item.accountId === t.accountId;
  const due = item.dueDates[0] ?? item.due;
  const day = Boolean(due) && Math.abs(due!.getTime() - t.date.toDate().getTime()) <= 7 * DAY;
  const score = (name ? 4 : 0) + (amount ? 3 : 0) + (wallet ? 1 : 0) + (day ? 1 : 0);
  return { score, why: name && amount ? 'Same name and amount' : name ? 'Same name' : amount ? `Same amount${wallet ? ' and wallet' : ''}` : '' };
}

const matchOf = (item: ItemMonth, t: LedgerTx, l: { score: number; why: string }): PaymentMatch => ({
  id: t.id,
  name: t.description?.trim() || 'Payment',
  date: t.date.toDate(),
  amount: t.amount,
  walletId: t.accountId,
  itemId: item.itemId,
  bucketId: item.bucketId,
  itemName: item.name,
  basket: item.bucketName,
  why: l.why,
  score: l.score,
});

const waiting = (i: ItemMonth) => i.type === 'Expense' && !i.archived && i.planned > 0.5;

/**
 * Recorded payments that look like the ones planned items are waiting for,
 * each payment offered once, for the item it fits best. `of` narrows it to
 * what one income pays for, or to one item.
 */
export function suggestLinks(budget: Pick<MonthBudget, 'items'>, transactions: LedgerTx[], of: { lineId?: string; itemId?: string } = {}): PaymentMatch[] {
  const items = budget.items.filter(waiting);
  const pairs = items.flatMap((item) =>
    transactions.flatMap((t) => {
      const l = look(item, t);
      // An income somebody chose for it stays chosen.
      if (!l || l.score < 5 || (l.score < 20 && t.fundingLineId && !item.funding.some((f) => f.lineId === t.fundingLineId))) return [];
      return [{ item, match: matchOf(item, t, l) }];
    }),
  );
  pairs.sort((a, b) => b.match.score - a.match.score || a.match.date.getTime() - b.match.date.getTime());
  const used = new Set<string>();
  const left = new Map(items.map((i) => [i.itemId, i.planned - i.actual]));
  const out: PaymentMatch[] = [];
  for (const { item, match } of pairs) {
    if (used.has(match.id)) continue;
    // One already on the item adds nothing to it; any other needs something still to pay.
    if (match.score < 20) {
      const rest = left.get(item.itemId)!;
      if (rest <= 0.5) continue;
      left.set(item.itemId, rest - match.amount);
    }
    used.add(match.id);
    if ((!of.itemId || of.itemId === item.itemId) && (!of.lineId || item.funding.some((f) => f.lineId === of.lineId))) out.push(match);
  }
  return out;
}

/** Every payment of the month that could be the one an item waits for, the likeliest first. */
export function possiblePayments(budget: Pick<MonthBudget, 'items'>, transactions: LedgerTx[], itemId: string): PaymentMatch[] {
  const item = budget.items.find((i) => i.itemId === itemId);
  if (!item) return [];
  return transactions
    .flatMap((t) => {
      const l = look(item, t);
      return l ? [matchOf(item, t, l)] : [];
    })
    .sort((a, b) => b.score - a.score || b.date.getTime() - a.date.getTime());
}
