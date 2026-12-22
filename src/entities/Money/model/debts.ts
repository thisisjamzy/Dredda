// Debts (design page Debts): what each one has left, what comes next, the
// figures over the list, and what the forms say before saving. All the sums
// are Dreda's (src/core/viewmodels/debtInterest.ts and debtSchedule.ts);
// this turns them into the page's words. Pure, tested in
// test/moneyDebts.test.ts.

import { addPlanInterval, type PlanInterval, type PlanLike } from '@/src/core/viewmodels/debt';
import { advance, balanceOf, interestWords, replayDebt, startState, type InterestState, type InterestTerms } from '@/src/core/viewmodels/debtInterest';
import { repaymentSchedule, type Schedule, type ScheduledLike } from '@/src/core/viewmodels/debtSchedule';
import type { FieldDef, ListQuery } from '@/src/core/shared/listQuery/engine';
import { amount, monthName, shortDay } from './format';

export type DebtSide = 'owe' | 'owed';

export interface DebtRepayment {
  id: string;
  amount: number;
  date: Date;
  note: string;
  /** The wallet it was paid from (or into); null when no wallet moved. */
  walletId: string | null;
  createdAt: Date | null;
}

export interface DebtScheduled extends ScheduledLike {
  walletId: string | null;
  note: string;
  /** Dreda's legacy "paid from another loan": shown read only. */
  fromLoan?: boolean;
}

/** One stored debt, in the currency amounts are shown in. */
export interface DebtSource {
  id: string;
  name: string;
  /** Who it is with. */
  lender: string;
  side: DebtSide;
  status: 'active' | 'forgiven' | 'cancelled' | 'planned' | 'not_happened';
  archived: boolean;
  /** The wallet the money went into (or came out of); null when none moved. */
  walletId: string | null;
  principal: number;
  balance: number;
  repaid: number;
  startDate: Date;
  terms: InterestTerms | null;
  plan: PlanLike | null;
  planWalletId: string | null;
  /** The plan is paid from another loan (Dreda's legacy source). */
  planFromLoan?: boolean;
  scheduled: DebtScheduled[];
  notes: string;
  repayments: DebtRepayment[];
  settled: { amount: number; date: Date } | null;
  paidOffAt: Date | null;
  expected: { amount: number; date: Date; walletId: string | null; confirmed: boolean; confidence?: 'confirmed' | 'likely' | 'uncertain'; repayments?: { date: Date; amount: number }[] } | null;
  /** It was planned before it arrived: what was expected then. */
  firstPlanned?: number | null;
}

export interface DebtDue {
  key: string;
  date: Date;
  amount: number;
  interest: number;
  walletId: string | null;
  /** Dreda's legacy "paid from another loan". */
  fromLoan?: boolean;
  overdue: boolean;
  scheduledId: string | null;
}

export interface DebtView {
  id: string;
  name: string;
  lender: string;
  side: DebtSide;
  /** "You owe Aunty Grace" */
  who: string;
  open: boolean;
  principal: number;
  left: number;
  /** Everything paid, interest included. */
  paid: number;
  /** Of that, what came off the amount borrowed. */
  paidPrincipal: number;
  percent: number;
  due: DebtDue[];
  next: DebtDue | null;
  overdue: DebtDue | null;
  interestPaid: number;
  interestToCome: number;
  /** The day the plan clears it, or null when it never does. */
  clearsOn: Date | null;
  state: InterestState;
  source: DebtSource;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "15 Jan", with the weekday: "Fri 15 Jan"; another year than this one's next is spelled out in details only. */
const fullDay = (d: Date) => `${shortDay(d)} ${d.getFullYear()}`;

export function whoLine(side: DebtSide, lender: string): string {
  if (side === 'owe') return lender ? `You owe ${lender}` : 'You owe this';
  return lender ? `${lender} owes you` : 'Owed to you';
}

/** Where it stands on a day: replayed with interest, or straight from its balance. */
function standing(d: DebtSource, on: Date): InterestState {
  if (d.terms) return replayDebt({ principalAmount: d.principal, startDate: d.startDate, interest: d.terms }, d.repayments, on).state;
  return advance({ ...startState(d.balance, d.startDate, null), principalRepaid: d.repaid }, on);
}

export const replayedState = standing;

const isClosed = (d: DebtSource) => d.status === 'forgiven' || d.status === 'cancelled' || d.archived;

/** A debt that exists: not one still expected, nor one that never came. */
export const isDebt = (d: DebtSource) => d.status !== 'planned' && d.status !== 'not_happened';

function scheduleOf(d: DebtSource, state: InterestState): Schedule {
  return repaymentSchedule(balanceOf(state), d.plan?.isActive ? d.plan : null, d.scheduled, 600, state);
}

export function debtView(d: DebtSource, now: Date): DebtView {
  const state = standing(d, now);
  const left = isClosed(d) && d.status !== 'active' ? 0 : balanceOf(state);
  const open = isDebt(d) && !isClosed(d) && left > 0.5;
  const schedule = open ? scheduleOf(d, state) : null;
  const due = (schedule?.events ?? [])
    .filter((e) => e.amount > 0.5)
    .map((e): DebtDue => {
      const one = e.scheduledId ? d.scheduled.find((s) => s.id === e.scheduledId) : null;
      return {
        key: e.key,
        date: e.date,
        amount: e.amount,
        interest: e.toInterest,
        walletId: (one ? one.walletId : d.planWalletId) ?? d.walletId,
        fromLoan: Boolean(one ? one.fromLoan : d.planFromLoan),
        overdue: dayStart(e.date) < dayStart(now),
        scheduledId: e.scheduledId,
      };
    });
  const paidPrincipal = d.terms ? state.principalRepaid : d.repaid;
  return {
    id: d.id,
    name: d.name,
    lender: d.lender,
    side: d.side,
    who: whoLine(d.side, d.lender),
    open,
    principal: d.principal,
    left,
    paid: d.repaid,
    paidPrincipal,
    percent: d.principal > 0 ? Math.min(100, Math.floor((paidPrincipal / d.principal) * 100 + 0.005)) : 0,
    due,
    next: due[0] ?? null,
    overdue: due.find((e) => e.overdue) ?? null,
    interestPaid: state.interestPaid,
    interestToCome: schedule?.interestToPay ?? 0,
    clearsOn: schedule?.paidOffOn ?? null,
    state,
    source: d,
  };
}

/** A row's payment line: "5 000 overdue", "Next 8 000, Thu 31 Dec"; the wide table splits it in two. */
export function nextWords(v: DebtView): { short: string; amount: string; when: string; overdue: boolean } {
  if (!v.open) {
    const s = v.source;
    const on = s.settled?.date ?? s.paidOffAt;
    const word = s.settled ? 'Closed' : s.archived ? 'Put away' : 'Paid off';
    const line = on ? `${word} ${shortDay(on)}` : word;
    return { short: line, amount: 'Closed', when: line, overdue: false };
  }
  if (!v.next) return { short: 'No date set', amount: 'Not set', when: 'No date set', overdue: false };
  const day = shortDay(v.next.date);
  if (v.next.overdue) return { short: `${amount(v.next.amount)} overdue`, amount: amount(v.next.amount), when: `Overdue since ${day}`, overdue: true };
  return { short: `Next ${amount(v.next.amount)}, ${day}`, amount: amount(v.next.amount), when: v.side === 'owed' ? `Expected ${day}` : day, overdue: false };
}

// ---- The list's card and figures ----

export interface DebtsSummary {
  label: string;
  figure: number;
  line: string;
  rows: { label: string; value: number }[];
  figures: { label: string; value: number; sub: string; href: string | null }[];
}

export function debtsSummary(views: DebtView[], now: Date, filtered = false): DebtsSummary {
  const open = views.filter((v) => v.open);
  const owe = open.filter((v) => v.side === 'owe');
  const owed = open.filter((v) => v.side === 'owed');
  const sum = (list: DebtView[], of: (v: DebtView) => number) => r2(list.reduce((s, v) => s + of(v), 0));
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const dueBy = (list: DebtView[]) => sum(list, (v) => v.due.filter((e) => e.date < end).reduce((s, e) => s + e.amount, 0));
  const across = (n: number) => (n === 0 ? 'None' : `Across ${count(n, 'debt')}`);
  const onlyOwed = owe.length === 0 && owed.length > 0;
  const main = onlyOwed ? owed : owe;
  const interest = main.filter((v) => v.interestToCome > 0.5);
  const paid = main.filter((v) => v.paid > 0.5);
  const month = monthName(now);
  return {
    label: onlyOwed ? 'Owed to you' : filtered && owed.length === 0 ? 'You owe' : 'Total owed',
    figure: sum(main, (v) => v.left),
    line: main.length ? across(main.length) : 'You owe nothing',
    rows: [...(!onlyOwed && owed.length ? [{ label: 'Owed to you', value: sum(owed, (v) => v.left) }] : []), { label: `${onlyOwed ? 'Expected' : 'Due'} in ${month}`, value: dueBy(main) }],
    figures: [
      { label: 'Paid back so far', value: sum(paid, (v) => v.paid), sub: across(paid.length), href: null },
      {
        label: 'Interest to come',
        value: sum(interest, (v) => v.interestToCome),
        sub: interest.length === 1 ? interest[0].name : across(interest.length),
        href: interest.length === 1 ? `/debts/${encodeURIComponent(interest[0].id)}` : null,
      },
    ],
  };
}

/** "4 open debts", "2 debts you owe", "1 of 4 debts". */
export function debtsCount(shown: DebtView[], all: DebtView[], query: ListQuery): string {
  const open = all.filter((v) => v.open).length;
  if (query.filters.length === 0 && !query.search.trim()) return open === 0 ? 'No open debts' : count(open, 'open debt');
  const only = query.filters.length === 1 && !query.search.trim() ? query.filters[0] : null;
  const value = only?.op === 'any_of' && Array.isArray(only.value) && only.value.length === 1 ? String(only.value[0]) : null;
  if (only?.field === 'side' && value) return `${count(shown.length, 'debt')} ${value === 'owe' ? 'you owe' : 'owed to you'}`;
  if (only?.field === 'state' && value) return count(shown.length, `${value} debt`);
  return `${shown.length} of ${count(all.length, 'debt')}`;
}

// ---- Sort and filter ----

export const DEBTS_LIST_ID = 'debts-list';
export const DEBTS_DEFAULTS: ListQuery = { filters: [], advanced: null, sorts: [{ id: 'next', field: 'next', dir: 'asc' }], search: '' };

export function debtFields(views: DebtView[], walletName: (id: string | null) => string): FieldDef<DebtView>[] {
  const people = [...new Set(views.map((v) => v.lender).filter(Boolean))].sort();
  const wallets = [...new Set(views.flatMap((v) => [v.source.walletId, v.next?.walletId ?? null]).filter((x): x is string => Boolean(x)))];
  return [
    { id: 'side', label: 'You owe or owed to you', type: 'select', get: (v) => v.side, options: [{ value: 'owe', label: 'You owe' }, { value: 'owed', label: 'Owed to you' }] },
    { id: 'who', label: 'Who it is with', type: 'select', get: (v) => v.lender || null, options: people.map((p) => ({ value: p, label: p })) },
    { id: 'wallet', label: 'Wallet', type: 'select', get: (v) => [v.source.walletId, v.next?.walletId ?? null].filter((x): x is string => Boolean(x)), options: wallets.map((w) => ({ value: w, label: walletName(w) })) },
    { id: 'next', label: 'Next payment', type: 'date', get: (v) => v.next?.date ?? null, directions: { asc: 'Soonest first', desc: 'Latest first' } },
    { id: 'interest', label: 'Interest', type: 'select', get: (v) => (v.source.terms ? 'yes' : 'no'), options: [{ value: 'yes', label: 'With interest' }, { value: 'no', label: 'No interest' }] },
    { id: 'state', label: 'Open or closed', type: 'select', get: (v) => (v.open ? 'open' : 'closed'), options: [{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }] },
    { id: 'left', label: 'What is left', type: 'currency', get: (v) => v.left },
    { id: 'name', label: 'Name', type: 'text', get: (v) => v.name, searchable: true },
  ];
}

/** Closed debts stay out of the list until a filter asks about them. */
export const listable = (views: DebtView[], query: ListQuery) => (query.filters.some((f) => f.field === 'state') ? views : views.filter((v) => v.open));

// ---- One debt ----

export const EVERY: Record<PlanInterval, string> = { weekly: 'a week', biweekly: 'every 2 weeks', monthly: 'a month', yearly: 'a year' };
export const HOW_OFTEN: { value: PlanInterval; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Fortnightly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

/** The Interest section: "2% a month, simple" over what was paid and what is to come. */
export function interestLines(v: DebtView): { title: string; line: string } | null {
  if (!v.source.terms) return null;
  const w = interestWords(v.source.terms);
  const added: Record<string, string> = { daily: 'every day', weekly: 'every week', monthly: 'every month', yearly: 'every year' };
  const title = `${w.rate}, ${w.compounding ? `compound, added ${added[w.compounding]}` : 'simple'}`;
  if (!v.open) return { title, line: `${amount(v.interestPaid)} paid in all.` };
  const toCome = v.clearsOn ? `About ${amount(v.interestToCome)} still to come.` : v.due.length ? 'The planned payments do not clear it yet.' : 'Plan the repayments to see what is still to come.';
  return { title, line: `${amount(v.interestPaid)} paid so far. ${toCome}` };
}

/** The Payment plan section: "5 000 every 2 weeks", "Next on Sat 26 Dec. The last one is on Sat 6 Feb." */
export function planLines(v: DebtView): { title: string; line: string } {
  const p = v.source.plan?.isActive ? v.source.plan : null;
  const coming = v.due.filter((e) => !e.overdue);
  const last = v.clearsOn && v.due.length > 1 ? v.due[v.due.length - 1] : null;
  const next = coming[0] ?? null;
  const tail = [next ? `Next on ${shortDay(next.date)}.` : '', last && last !== next ? `The last one is on ${shortDay(last.date)}.` : ''].filter(Boolean).join(' ');
  if (p) return { title: `${amount(p.amount)} ${EVERY[p.interval]}`, line: v.clearsOn ? tail : `${tail} It does not clear the debt yet.`.trim() };
  if (v.due.length === 1 && v.clearsOn) return { title: `All of it on ${shortDay(v.due[0].date)}`, line: 'One payment, then it is done.' };
  if (v.due.length) return { title: `${count(v.due.length, 'planned repayment')}`, line: v.clearsOn ? tail : `${tail} They do not cover all of it yet.`.trim() };
  return { title: 'No plan yet', line: v.side === 'owe' ? 'Split it into regular payments, so you know what is next.' : 'Set when you expect it back, so you know what is next.' };
}

/** The Details rows. "Repay by" is the day the plan clears it. */
export function debtFacts(v: DebtView, walletName: (id: string | null) => string): { label: string; value: string }[] {
  const d = v.source;
  const lent = v.side === 'owed';
  return [
    { label: lent ? 'Lent to' : 'Lender', value: v.lender || 'Not said' },
    { label: lent ? 'Lent on' : 'Borrowed on', value: fullDay(d.startDate) },
    ...(v.clearsOn ? [{ label: lent ? 'Back by' : 'Repay by', value: fullDay(v.clearsOn) }] : []),
    { label: lent ? 'Came from' : 'Went into', value: d.walletId ? walletName(d.walletId) : 'No wallet' },
    ...(d.notes ? [{ label: 'Notes', value: d.notes }] : []),
  ];
}

/** Each repayment, newest first, with how it split. */
export function repaymentRows(v: DebtView): (DebtRepayment & { toInterest: number; toPrincipal: number })[] {
  const d = v.source;
  const splits = d.terms ? replayDebt({ principalAmount: d.principal, startDate: d.startDate, interest: d.terms }, d.repayments, d.startDate).splits : null;
  return [...d.repayments]
    .sort((a, b) => b.date.getTime() - a.date.getTime() || (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
    .map((r) => ({ ...r, toInterest: splits?.get(r.id)?.toInterest ?? 0, toPrincipal: splits?.get(r.id)?.toPrincipal ?? r.amount }));
}

/** The first line of its story: "Borrowed", "Bought on credit", "Lent". */
export function firstLine(v: DebtView, walletName: (id: string | null) => string): { title: string; note: string; amount: string } {
  const d = v.source;
  const lent = v.side === 'owed';
  const wallet = d.walletId ? `${lent ? 'from' : 'into'} ${walletName(d.walletId)}` : 'no wallet';
  return { title: lent ? (d.walletId ? 'Lent' : 'Sold or lent') : d.walletId ? 'Borrowed' : 'Bought on credit', note: `${fullDay(d.startDate)}, ${wallet}`, amount: `${lent ? '' : '+'}${amount(d.principal)}` };
}

// ---- What a form says before saving ----

/** A repayment of `n` on a day: how it splits, and what is left after it. */
export function repayPreview(d: DebtSource, n: number, on: Date): { toInterest: number; toPrincipal: number; left: number; owed: number } {
  if (!d.terms) {
    const left = Math.max(0, d.balance);
    return { toInterest: 0, toPrincipal: Math.min(n, left), left: r2(Math.max(0, left - n)), owed: left };
  }
  const like = { principalAmount: d.principal, startDate: d.startDate, interest: d.terms };
  const lastDay = d.repayments.reduce((m, r) => (r.date > m ? r.date : m), on);
  const owed = balanceOf(replayDebt(like, d.repayments, on).state);
  const { state, splits } = replayDebt(like, [...d.repayments, { id: 'new', amount: n, date: on, createdAt: new Date(8.64e15) }], lastDay);
  const split = splits.get('new')!;
  return { ...split, left: balanceOf(state), owed };
}

/** Which planned repayment an amount settles: the next one, when it pays at least that much. */
export function settlesScheduled(v: DebtView, n: number): string | null {
  return v.next?.scheduledId && n >= v.next.amount - 0.5 ? v.next.scheduledId : null;
}

export interface PlanPreview {
  payments: number;
  last: Date | null;
  interest: number;
  clears: boolean;
}

/** What a plan comes to: how many payments, the last one, and the interest in all. */
export function planPreview(state: InterestState, plan: PlanLike | null, scheduled: ScheduledLike[]): PlanPreview {
  const s = repaymentSchedule(balanceOf(state), plan, scheduled, 600, state);
  const events = s.events.filter((e) => e.amount > 0.5);
  return { payments: events.length, last: s.paidOffOn, interest: s.interestToPay, clears: Boolean(s.paidOffOn) };
}

export function planPreviewWords(p: PlanPreview, interest: boolean): string {
  if (!p.payments) return 'Type the amount of each payment.';
  if (!p.clears || !p.last) return 'At this amount the interest grows faster than you pay. Choose a bigger payment.';
  return `${count(p.payments, 'payment')}, the last on ${fullDay(p.last)}.${interest ? ` About ${amount(p.interest)} in interest in all.` : ''}`;
}

/** The state a new debt starts from, with interest added up to today when it began in the past. */
export function newDebtState(principal: number, start: Date, terms: InterestTerms | null, now: Date): InterestState {
  return advance(startState(principal, start, terms), now);
}

/** The next date a plan would usually start: one step after today. */
export const firstPaymentAfter = (now: Date, interval: PlanInterval = 'monthly') => addPlanInterval(new Date(now.getFullYear(), now.getMonth(), now.getDate()), interval);

/** A loan nobody named: "Loan from Njangi group". */
export const loanName = (name: string, lender: string, side: DebtSide = 'owe') => name.trim() || (lender.trim() ? `Loan ${side === 'owe' ? 'from' : 'to'} ${lender.trim()}` : side === 'owe' ? 'Loan' : 'Money lent');

export type CloseWay = 'full' | 'off' | 'less';

/** The three ways to close a debt, in the words for its side. */
export function closeWays(v: DebtView): { value: CloseWay; title: string; note: string }[] {
  const left = amount(v.left);
  const who = v.lender || 'They';
  if (v.side === 'owed')
    return [
      { value: 'full', title: 'Paid back in full', note: `Records ${left} coming in` },
      { value: 'off', title: v.lender ? `I let ${v.lender} off the rest` : 'I let them off the rest', note: `No money moves. The ${left} is written off` },
      { value: 'less', title: 'Settled for less', note: 'You enter what you were paid' },
    ];
  return [
    { value: 'full', title: 'Paid in full', note: `Records a repayment of ${left}` },
    { value: 'off', title: `${who} let me off the rest`, note: `No money moves. The ${left} is written off` },
    { value: 'less', title: 'Settled for less', note: 'You enter what you paid' },
  ];
}
