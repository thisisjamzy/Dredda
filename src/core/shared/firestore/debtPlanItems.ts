// Debt repayments, planned in one place (James, 29 December 2026; issue 32).
//
// A repayment is planned on its debt only: the repeating plan and the dated
// repayments the debt page shows. The budget reads the Debt repayments
// basket's lines from that plan every time, the way the debt page does,
// instead of trusting the copies stored as basket items, which drifted
// (a line left after its debt was paid off, a repeating plan with no line
// at all). Nothing is written: this only changes what the budget reads.
//
//   - Every repayment the plan still expects (repeating or dated, overdue
//     included) is a line on its due day.
//   - A stored line with something paid against it stays, as the record of
//     what was paid; an unpaid stored line is dropped, the plan's line
//     takes its place (same id for a dated repayment, so links still hold).
//   - A repayment recorded on a debt with no line (the repeating plan's, or
//     an extra one) gets a paid line of its own, so it counts as planned
//     debt repayment in its month instead of unplanned spending.
//
// A loan still expected plans nothing yet: its repayments stay in Income
// planning's forecast until it comes in.

import { Timestamp } from 'firebase/firestore';
import { repaymentSchedule } from '../../viewmodels/debtSchedule';
import { interestTermsOf, stateFromStored } from '../debt/interest';
import { accountOf, automationOf, hasBudgetLine, lineIdOf, planLikeOf, PRIORITY, REPAYMENTS_BASKET_ID, REPAYMENTS_CATEGORY_ID, scheduledLikeOf } from './debtSchedule';
import type { FirestoreBucket, FirestoreBucketLineItem, FirestoreDebt, FirestoreTransaction } from './types';

type Item = FirestoreBucketLineItem & { id: string };

const short = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const dayKey = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

/** A debt that still plans repayments in the budget: money you owe, open, with something left. */
export function plansRepayments(d: FirestoreDebt): boolean {
  return (d.direction ?? 'owe') === 'owe' && (d.status ?? 'active') === 'active' && !d.archivedAt && d.currentBalance > 0.5;
}

const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** A kept line ends with its last payment's month (or its own date's, when it has no dated payment). */
export function endAtLastPayment(i: Item): Item {
  const dates = (i.payments ?? []).map((p) => p.date?.toDate?.()).filter((d): d is Date => Boolean(d));
  const last = dates.length ? dates.reduce((a, b) => (b > a ? b : a)) : (i.completedAt?.toDate?.() ?? i.dueDate?.toDate() ?? null);
  if (!last) return i;
  const end = monthOf(last);
  return { ...i, retiredAfter: i.retiredAfter && i.retiredAfter < end ? i.retiredAfter : end };
}

/** A stored line that holds a payment: kept as history. */
export const paidLine = (i: Pick<FirestoreBucketLineItem, 'payments' | 'completed' | 'actualAmount'>) => Boolean(i.payments?.length || i.completed || (i.actualAmount ?? 0) > 0.004);

function line(debt: FirestoreDebt, id: string, date: Date, amount: number, extra: Partial<FirestoreBucketLineItem>): Item {
  return {
    id,
    goalId: REPAYMENTS_BASKET_ID,
    name: `${debt.name}, ${short(date)}`,
    description: '',
    amount,
    priority: PRIORITY[debt.priority] ?? 'Medium',
    necessity: 'MustHave',
    expenseKind: 'Fixed',
    categoryId: REPAYMENTS_CATEGORY_ID,
    accountId: debt.accountId ?? null,
    toAccountId: null,
    charges: null,
    dueDate: Timestamp.fromDate(date),
    recurrence: null,
    automation: { mode: 'off', trigger: 'due', amountMode: 'fixed' },
    debtId: debt.id,
    scheduledRepaymentId: null,
    source: 'budget_line',
    subItems: [],
    rank: date.getTime(),
    completed: false,
    completedAt: null,
    expenseId: null,
    transferId: null,
    ...extra,
  } as unknown as Item;
}

/** The lines a debt's plan expects from today on, overdue ones included (what its page shows). */
export function planLines(debt: FirestoreDebt, now: Date): Item[] {
  if (!plansRepayments(debt)) return [];
  const scheduled = debt.paymentPlan.scheduled ?? [];
  const plan = planLikeOf(debt);
  const schedule = repaymentSchedule(debt.currentBalance, plan?.isActive ? plan : null, scheduledLikeOf(scheduled), 600, interestTermsOf(debt) ? stateFromStored(debt, now) : null);
  const out: Item[] = [];
  for (const e of schedule.events) {
    if (e.amount <= 0.5) continue;
    const s = e.scheduledId ? scheduled.find((x) => x.id === e.scheduledId) : null;
    const paidFrom = s ? s.paidFrom : (debt.paymentPlan.recurring?.paidFrom ?? null);
    if (!hasBudgetLine(debt, paidFrom)) continue;
    out.push(
      line(debt, s ? (s.itemId ?? lineIdOf(debt.id, s.id)) : `debt_${debt.id}_r${dayKey(e.date)}`, e.date, e.amount, {
        description: s?.note ?? '',
        accountId: accountOf(debt, paidFrom),
        automation: s ? automationOf(s) : automationOf({ automation: debt.paymentPlan.recurring?.automation ?? 'off', paidFrom }),
        scheduledRepaymentId: s?.id ?? null,
      }),
    );
  }
  return out;
}

export interface DebtPlanInput {
  buckets: FirestoreBucket[];
  itemsByBucket: Record<string, Item[]>;
  debts: FirestoreDebt[];
  transactions: FirestoreTransaction[];
  now: Date;
}

/**
 * The budget's inputs with the Debt repayments basket read from the debts'
 * plans. Pure: nothing is stored.
 */
export function withDebtPlan(input: DebtPlanInput): { buckets: FirestoreBucket[]; itemsByBucket: Record<string, Item[]>; transactions: FirestoreTransaction[] } {
  const stored = input.itemsByBucket[REPAYMENTS_BASKET_ID] ?? [];
  // A paid line is history: it stays in the months it was paid, and never repeats into the months
  // after (James, 30 December 2026: Car Loan, paid off on 20 December, was still planned in January).
  const kept = stored.filter(paidLine).map(endAtLastPayment);
  const keptIds = new Set(kept.map((i) => i.id));
  const planned = input.debts.flatMap((d) => planLines(d, input.now)).filter((i) => !keptIds.has(i.id));
  // Repayments recorded with no line: a paid line each, and the entry linked to it here only.
  const byId = new Map(input.debts.map((d) => [d.id, d]));
  const extra: Item[] = [];
  const transactions = input.transactions.map((t) => {
    if (!t.linkedDebtId || t.bucketItem || t.direction !== 'Outflow') return t;
    const debt = byId.get(t.linkedDebtId);
    if (!debt) return t;
    // Money lent is not unplanned spending either: it comes back.
    const lent = (debt.direction ?? 'owe') === 'owed';
    if (!lent && !t.isDebtRepayment) return t;
    const id = `debt_${debt.id}_paid_${t.id}`;
    extra.push(line(debt, id, t.date.toDate(), t.amount, { accountId: t.accountId, completed: true, ...(lent ? { name: `Lent: ${debt.name}` } : {}) }));
    return { ...t, bucketItem: { bucketId: REPAYMENTS_BASKET_ID, itemId: id } } as FirestoreTransaction;
  });
  const items = [...kept, ...planned, ...extra];
  const hasBasket = input.buckets.some((b) => b.id === REPAYMENTS_BASKET_ID);
  const buckets =
    hasBasket || !items.length
      ? input.buckets
      : [
          ...input.buckets,
          {
            id: REPAYMENTS_BASKET_ID,
            name: 'Debt repayments',
            description: 'Scheduled repayments of your debts. Dredda keeps this basket up to date from each debt.',
            totalAmount: 0,
            lineItemCount: 0,
            completedLineItemCount: 0,
            amountCompleted: 0,
            currency: '',
            deadline: null,
            archived: false,
            kind: 'Fixed',
            type: 'Expense',
            managed: 'debt_repayments',
          } as unknown as FirestoreBucket,
        ];
  return { buckets, itemsByBucket: { ...input.itemsByBucket, [REPAYMENTS_BASKET_ID]: items }, transactions };
}

export interface PlanCheckRow {
  id: string;
  debtId: string | null;
  name: string;
  date: Date | null;
  amount: number;
  /** What the debt's plan says instead (changed lines). */
  now?: { date: Date | null; amount: number };
}

export interface PlanCheck {
  /** Stored copies nothing plans any more: the budget no longer counts them. */
  stale: PlanCheckRow[];
  /** Stored copies whose date or amount differ from the plan: the budget counts the plan's. */
  changed: PlanCheckRow[];
  /** Repayments the plan expects that had no copy, so the budget used to miss them. */
  added: PlanCheckRow[];
}

const sameDay = (a: Date | null, b: Date | null) => (a && b ? a.toDateString() === b.toDateString() : a === b);

/** The stored copies against the debts' plans (issue 32, step 1): what reading the plan changed. */
export function debtPlanCheck(stored: Item[], debts: FirestoreDebt[], now: Date): PlanCheck {
  const plan = new Map(debts.flatMap((d) => planLines(d, now)).map((i) => [i.id, i]));
  const copies = stored.filter((i) => !paidLine(i));
  const storedIds = new Set(stored.map((i) => i.id));
  const row = (i: Item): PlanCheckRow => ({ id: i.id, debtId: i.debtId ?? null, name: i.name, date: i.dueDate?.toDate() ?? null, amount: i.amount });
  const stale: PlanCheckRow[] = [];
  const changed: PlanCheckRow[] = [];
  for (const c of copies) {
    const p = plan.get(c.id);
    if (!p) stale.push(row(c));
    else if (Math.abs(p.amount - c.amount) > 0.5 || !sameDay(p.dueDate?.toDate() ?? null, c.dueDate?.toDate() ?? null)) changed.push({ ...row(c), now: { date: p.dueDate?.toDate() ?? null, amount: p.amount } });
  }
  const added = [...plan.values()].filter((p) => !storedIds.has(p.id)).map(row);
  const byDate = (a: PlanCheckRow, b: PlanCheckRow) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0);
  return { stale: stale.sort(byDate), changed: changed.sort(byDate), added: added.sort(byDate) };
}
