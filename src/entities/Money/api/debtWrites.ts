'use client';

// Debts, both ways. A debt is a basket: one line for the money borrowed (or
// lent), one for what is paid back, and a line for each repayment planned.
// What is left is always worked out from its entries.

import { ALWAYS, debtFigures, duesOf, monthOf, type Basket, type DebtInterest, type Item } from '@/src/core/ledger';
import { Refused } from '@/src/core/ledger/store';
import { debtFundingKey } from '@/src/core/shared/budget/funding';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import type { DebtInterestInput } from '@/src/core/shared/firestore/aggregation';
import type { PlanInterval } from '@/src/core/viewmodels/debt';
import { loanName, type CloseWay, type DebtSide } from '../model/debts';
import { plannedRepaymentFor } from '../model/paymentLinks';
import type { LoanPick } from '../model/loanPurpose';
import { backSide, dayFromDate, Draft, EVERY_OF, inCurrency, loanSide, repeatFrom, sideLine, todayHere, when, type Day, type Undo } from './ledgerDraft';
import { repeatOf, setSources, startingOn } from './planDraft';

export interface DebtPlanDraft {
  amount: number;
  interval: PlanInterval;
  first: Date;
  walletId: string | null;
}

export interface DebtDraft {
  side: DebtSide;
  amount: number;
  name: string;
  lender: string;
  date: Date;
  walletId: string | null;
  repayBy: Date | null;
  notes: string;
  interest: Omit<DebtInterestInput, 'startDate'> | null;
  plan: DebtPlanDraft | null;
}

/** The note on the dated repayment that stands for "Repay by": all of what is left on that day. */
const REPAY_BY = 'Repay by';
const short = (day: Day) => new Date(`${day}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const interestOf = (i: DebtDraft['interest']): DebtInterest | null => (i && i.rate > 0 ? { rate: i.rate, ratePeriod: i.ratePeriod, method: i.method, compounding: i.method === 'compound' ? (i.compounding ?? 'monthly') : null, startsOn: null } : null);

/** A dated repayment. No amount: whatever is left then. */
function datedLine(d: Draft, debtId: string, r: { day: Day; amount: number | null; walletId: string | null; note: string }, id = crypto.randomUUID()): string {
  const side = backSide(d, debtId);
  d.addItem({ id, basketId: debtId, name: `${d.basketOf(debtId).name}, ${short(r.day)}`, direction: side, repeat: [], dueDate: r.day, amounts: r.amount === null ? [] : [{ from: ALWAYS, amount: r.amount }], description: r.note || null, [side === 'out' ? 'fromWalletId' : 'toWalletId']: r.walletId });
  return id;
}

/** The line that repeats, when regular payments are planned. */
const planLine = (d: Draft, debtId: string): Item | null => d.itemsIn(debtId).find((i) => i.direction === backSide(d, debtId) && repeatOf(d, i).length) ?? null;
const openDated = (d: Draft, debtId: string): Item[] => d.itemsIn(debtId).filter((i) => i.direction === backSide(d, debtId) && !repeatOf(d, i).length && i.dueDate && !paidOn(d, i));
const paidOn = (d: Draft, i: Item) => (i.direction === 'in' ? d.book.entriesFrom : d.book.entriesFor).get(i.id)?.length ?? 0;

function setRegular(d: Draft, debtId: string, plan: DebtPlanDraft | null): void {
  const at = planLine(d, debtId);
  const wallet = backSide(d, debtId) === 'out' ? 'fromWalletId' : 'toWalletId';
  if (!plan) {
    // It stops. What was paid keeps its days.
    if (!at) return;
    const r = repeatOf(d, at);
    if (!paidOn(d, at)) d.setItem(at.id, { visibility: 'deleted' });
    else d.setItem(at.id, { repeat: [...r.slice(0, -1), { ...r.at(-1)!, until: todayHere() }] });
    return;
  }
  const first = dayFromDate(plan.first);
  const every = EVERY_OF[plan.interval];
  const name = `${d.basketOf(debtId).name}, every ${{ week: 'week', two_weeks: 'two weeks', month: 'month', year: 'year' }[every as 'week']}`;
  if (!at) return void d.addItem({ id: crypto.randomUUID(), basketId: debtId, name, direction: backSide(d, debtId), amounts: [{ from: ALWAYS, amount: plan.amount }], repeat: [repeatFrom(first, every)], [wallet]: plan.walletId });
  const r = repeatOf(d, at);
  const fresh = !paidOn(d, at) || first <= r[0].from;
  d.setItem(at.id, {
    name,
    amounts: fresh ? [{ from: ALWAYS, amount: plan.amount }] : startingOn(at.amounts, { from: first, amount: plan.amount }),
    repeat: fresh ? [repeatFrom(first, every)] : startingOn(r.filter((x) => x.from < first).map((x) => ({ ...x, until: null })), repeatFrom(first, every)),
    [wallet]: plan.walletId ?? at[wallet],
  });
  for (const c of d.book.changesOf.get(at.id) ?? []) if (c.kind === 'changed') d.undoChange(c.id);
}

/** The debt itself, both ways, with its plan. Returns the line its money goes on. */
export function newLoan(d: Draft, v: { side: DebtDraft['side']; name?: string; lender: string; day: string; notes: string; interest?: DebtDraft['interest']; repayBy: string | null; plan: DebtDraft['plan']; walletId: string | null }): string {
  const id = crypto.randomUUID();
  d.addBasket({ id, type: 'debt', name: loanName(v.name ?? '', v.lender, v.side), currency: d.book.ledger.homeCurrency, startsOn: v.day, notes: v.notes.trim() || null, debt: { direction: v.side, toYourself: false, with: v.lender.trim() || null, interest: interestOf(v.interest ?? null), priority: 'Medium', confidence: null } });
  const line = sideLine(d, id, loanSide(d, id));
  sideLine(d, id, backSide(d, id));
  if (v.plan) setRegular(d, id, v.plan);
  if (v.repayBy) datedLine(d, id, { day: v.repayBy, amount: null, walletId: v.plan?.walletId ?? v.walletId, note: REPAY_BY });
  return line;
}

/** A new debt, with its money going into (or out of) a wallet when one is chosen. */
async function addDebtWrite(_uid: string, v: DebtDraft, ctx: CurrencyContext, credit?: { transactionId: string; description?: string; categoryId?: string | null; bucketItem?: unknown; fee?: number }): Promise<string> {
  const d = new Draft();
  const at = when(v.date);
  const line = newLoan(d, { side: v.side, name: v.name, lender: v.lender, day: at.day, notes: v.notes, interest: v.interest, repayBy: v.repayBy ? dayFromDate(v.repayBy) : null, plan: v.plan, walletId: v.walletId });
  const id = d.itemOf(line).basketId;
  const side = loanSide(d, id);
  const out = side === 'out';
  const link = { [out ? 'forItemId' : 'sourceItemId']: line };
  if (v.walletId) d.addEntry({ id: credit?.transactionId, type: side, ...at, amount: v.amount, [out ? 'fromWalletId' : 'toWalletId']: v.walletId, ...link, description: credit?.description || `${out ? 'Lent' : 'Loan received'}: ${d.basketOf(id).name}`, categoryId: credit?.categoryId ?? null, ...(out && credit?.fee ? { fee: credit.fee } : {}), ...inCurrency(d, { walletId: v.walletId, itemId: line, amount: v.amount, day: at.day }) });
  else d.addEntry({ type: 'off_book', ...at, amount: v.amount, ...link, reason: 'already_owed', description: 'Already owed' });
  await d.save();
  return id;
}
export const addDebt = guardWrite('addDebt', addDebtWrite);

/** Saves an edited debt. The amount is only changed before the first repayment (the form locks it). */
export async function editDebt(_uid: string, id: string, v: DebtDraft, _ctx: CurrencyContext): Promise<void> {
  const d = new Draft();
  const b = d.basketOf(id);
  const on = when(v.date);
  d.setBasket(id, { name: loanName(v.name, v.lender, v.side), notes: v.notes.trim() || null, startsOn: on.day, debt: { ...b.debt!, with: v.lender.trim() || null, interest: interestOf(v.interest) } });
  const side = loanSide(d, id);
  const out = side === 'out';
  const line = sideLine(d, id, side);
  const entries = (out ? d.book.entriesFor : d.book.entriesFrom).get(line) ?? [];
  const total = entries.reduce((n, e) => n + e.amount, 0);
  // Money that went through a wallet, or the whole of what was already owed.
  const main = entries.find((e) => e.walletIds.length) ?? entries[0];
  if (main) {
    const amount = Math.round((main.amount + v.amount - total) * 100) / 100;
    if (!(amount > 0)) throw new Refused('That is less than what is already recorded for this debt.');
    const wallet = { type: v.walletId ? side : ('off_book' as const), fromWalletId: out ? v.walletId : null, toWalletId: out ? null : v.walletId, reason: v.walletId ? null : ('already_owed' as const) };
    const dayChanged = on.day !== main.day;
    d.setEntry(main.id, { amount, ...(dayChanged ? { ...on, month: monthOf(on.day) } : {}), ...wallet, ...inCurrency(d, { walletId: v.walletId, itemId: line, amount, day: on.day }) });
  }
  const plan = planLine(d, id);
  const now = plan ? { r: repeatOf(d, plan).at(-1)!, amount: plan.amounts.at(-1)?.amount ?? 0, walletId: plan[backSide(d, id) === 'out' ? 'fromWalletId' : 'toWalletId'] } : null;
  const next = plan && now && !now.r.until ? nextDue(d, plan) : null;
  const same = (!next && !v.plan) || (next && v.plan && now && now.amount === v.plan.amount && now.r.every === EVERY_OF[v.plan.interval] && next.due === dayFromDate(v.plan.first) && now.walletId === v.plan.walletId);
  if (!same) setRegular(d, id, v.plan);
  const by = openDated(d, id).find((i) => !i.amounts.length);
  if (v.repayBy && !by) datedLine(d, id, { day: dayFromDate(v.repayBy), amount: null, walletId: v.plan?.walletId ?? v.walletId, note: REPAY_BY });
  else if (v.repayBy && by && by.dueDate !== dayFromDate(v.repayBy)) d.setItem(by.id, { dueDate: dayFromDate(v.repayBy), name: `${d.basketOf(id).name}, ${short(dayFromDate(v.repayBy))}` });
  else if (!v.repayBy && by) d.setItem(by.id, { visibility: 'deleted' });
  await d.save();
}

/** The next day a regular payment is due and not paid. */
function nextDue(d: Draft, plan: Item) {
  return duesOf(d.book, plan, '2100-12-31').dues.find((x) => x.state === 'planned' && x.paid < x.plan - 0.5) ?? null;
}

/** The dated repayment the forms show as "Repay by": everything left, not paid yet. */
export const repayByOf = <T extends { amountMode: 'set' | 'everything'; repaymentId?: string | null; recorded?: boolean }>(scheduled: T[] | undefined): T | undefined =>
  (scheduled ?? []).find((s) => s.amountMode === 'everything' && !s.repaymentId && !s.recorded);

/** Regular payments from here on; null stops them. Dated repayments stay. */
export async function savePlan(_uid: string, id: string, plan: DebtPlanDraft | null): Promise<void> {
  const d = new Draft();
  setRegular(d, id, plan);
  await d.save();
}

export async function planRepayment(_uid: string, id: string, input: { date: Date; amount: number; walletId: string | null; note?: string }): Promise<Undo> {
  const d = new Draft();
  datedLine(d, id, { day: dayFromDate(input.date), amount: input.amount, walletId: input.walletId, note: input.note?.trim() ?? '' });
  return d.save();
}

export async function unplanRepayment(uid: string, id: string, scheduledId: string): Promise<void> {
  await dropRepayment(uid, id, scheduledId);
}

/** Moves the next payment to a new date; the ones after it keep theirs. */
export async function moveDue(_uid: string, id: string, due: { scheduledId: string | null; amount: number }, date: Date): Promise<void> {
  const d = new Draft();
  const day = dayFromDate(date);
  if (due.scheduledId) {
    if (!d.hasItem(due.scheduledId)) throw new Refused('This payment is no longer planned.');
    d.setItem(due.scheduledId, { dueDate: day, name: `${d.basketOf(id).name}, ${short(day)}` });
  } else {
    const plan = planLine(d, id);
    const next = plan && nextDue(d, plan);
    if (!plan || !next) throw new Refused('This payment is no longer planned.');
    d.setChange({ kind: 'changed', itemId: plan.id, from: next.period!, due: day });
  }
  await d.save();
}

function planned(d: Draft, scheduledId: string): Item {
  if (!d.hasItem(scheduledId)) throw new Refused('This repayment is no longer planned.');
  const i = d.itemOf(scheduledId);
  if (paidOn(d, i)) throw new Refused('This repayment was already paid.');
  return i;
}

/** Changes one planned repayment's amount or date. Undo puts it back as it was. */
export async function changeRepayment(_uid: string, id: string, scheduledId: string, change: { amount?: number; date?: Date }): Promise<Undo> {
  const d = new Draft();
  planned(d, scheduledId);
  const day = change.date ? dayFromDate(change.date) : null;
  d.setItem(scheduledId, { ...(change.amount === undefined ? {} : { amounts: [{ from: ALWAYS, amount: change.amount }] }), ...(day ? { dueDate: day, name: `${d.basketOf(id).name}, ${short(day)}` } : {}) });
  return d.save();
}

/** Takes one planned repayment out. Undo puts it back. */
export async function dropRepayment(_uid: string, _id: string, scheduledId: string): Promise<Undo> {
  const d = new Draft();
  planned(d, scheduledId);
  d.setItem(scheduledId, { visibility: 'deleted' });
  return d.save();
}

export interface RepaymentDraft {
  amount: number;
  date: Date;
  walletId: string | null;
  note: string;
  /** The dated repayment this pays, when it does (model/debts.ts settlesScheduled). */
  scheduledId: string | null;
  /** It pays the plan's next payment as planned, so the plan keeps its own dates. */
  planned: boolean;
  /** What was taken on top, such as a mobile money charge. */
  charge?: number;
  occurredAt?: Date;
}

/** Everything still planned for a debt goes: it is paid, or let off. */
function endPlans(d: Draft, id: string, day: Day): void {
  for (const i of openDated(d, id)) d.setItem(i.id, { visibility: 'deleted' });
  const plan = planLine(d, id);
  if (!plan) return;
  const r = repeatOf(d, plan);
  if (!r.at(-1)!.until || r.at(-1)!.until! > day) d.setItem(plan.id, { repeat: [...r.slice(0, -1), { ...r.at(-1)!, until: day }] });
}

/** Adds the repayment to what the action saves. Returns what is left after it. */
function addRepayment(d: Draft, id: string, r: RepaymentDraft): number {
  const side = backSide(d, id);
  const out = side === 'out';
  const at = when(r.date, r.occurredAt);
  const open = openDated(d, id);
  const chosen = open.find((i) => i.id === r.scheduledId) ?? (r.scheduledId ? null : open.find((i) => i.id === plannedRepaymentFor(open.map((x) => ({ id: x.id, date: new Date(`${x.dueDate}T00:00`), amountMode: x.amounts.length ? ('set' as const) : ('everything' as const), amount: x.amounts.at(-1)?.amount ?? null, recorded: false })) as never, r.amount, r.date)?.id));
  const plan = !chosen && r.planned ? planLine(d, id) : null;
  const next = plan ? nextDue(d, plan) : null;
  const left = Math.round((debtFigures(d.book, id, at.day > todayHere() ? at.day : todayHere()).left - r.amount) * 100) / 100;
  // Part of "everything left" stays off that line, which then stands for what is left after it.
  const line = chosen && (chosen.amounts.length || left <= 0.5 || chosen.id === r.scheduledId) ? chosen.id : plan && next ? plan.id : sideLine(d, id, side);
  const name = d.basketOf(id).name;
  d.addEntry({
    type: r.walletId ? side : 'off_book',
    ...at,
    amount: r.amount,
    fee: r.walletId && out ? (r.charge ?? 0) : 0,
    [out ? 'fromWalletId' : 'toWalletId']: r.walletId,
    [out ? 'forItemId' : 'sourceItemId']: line,
    ...(plan && next && line === plan.id ? { [out ? 'forPeriods' : 'sourcePeriods']: [next.period!] } : {}),
    reason: r.walletId ? null : 'outside_dredda',
    description: r.note.trim() || `${out ? 'Repayment' : 'Paid back'}: ${name}`,
    ...inCurrency(d, { walletId: r.walletId, itemId: line, amount: r.amount, day: at.day }),
  });
  if (left <= 0.5) {
    // The line it paid keeps its day; the rest has nothing left to pay.
    const keep = d.itemOf(line);
    endPlans(d, id, at.day);
    if (keep.dueDate) d.setItem(line, { visibility: 'visible' });
  }
  return left;
}

/** Records money paid back, with its entry in a wallet when one is chosen. */
async function payDebtWrite(_uid: string, id: string, r: RepaymentDraft, _ctx?: CurrencyContext): Promise<Undo> {
  const d = new Draft();
  addRepayment(d, id, r);
  return d.save();
}
export const payDebt = guardWrite('payDebt', payDebtWrite);

/** Takes a recorded repayment back, with its entry. */
export async function removeRepayment(_uid: string, _id: string, repaymentId: string, _ctx?: CurrencyContext): Promise<void> {
  const d = new Draft();
  d.removeEntry(repaymentId);
  await d.save();
}

/** Closes a debt: paid in full, the rest let off, or settled for less. Undo puts everything back. */
export async function closeDebt(_uid: string, id: string, input: { way: CloseWay; side: DebtSide; amount: number; date: Date; walletId: string | null }, _ctx?: CurrencyContext): Promise<Undo> {
  const d = new Draft();
  const day = dayFromDate(input.date);
  let left = debtFigures(d.book, id, todayHere()).left;
  if (input.way !== 'off') left = addRepayment(d, id, { amount: input.amount, date: input.date, walletId: input.walletId, note: input.way === 'less' ? 'Settled for less' : '', scheduledId: null, planned: false });
  if (input.way !== 'full') {
    endPlans(d, id, day);
    if (left > 0.004) d.addEntry({ type: 'off_book', day, amount: left, [backSide(d, id) === 'out' ? 'forItemId' : 'sourceItemId']: sideLine(d, id, backSide(d, id)), reason: 'written_off', description: input.side === 'owe' ? 'Cancelled' : 'Forgiven' });
  }
  return d.save();
}

/** Takes a debt and its plan off every page. Its entries stay in Transactions, still marked as what they were. */
export async function removeDebt(_uid: string, id: string, _ctx?: CurrencyContext): Promise<void> {
  const d = new Draft();
  endPlans(d, id, todayHere());
  d.setBasket(id, { visibility: 'deleted' });
  await d.save();
}

// ---- A loan you expect ----

export interface ExpectedDraft {
  amount: number;
  name: string;
  lender: string;
  date: Date;
  walletId: string | null;
  confirmed: boolean;
  notes: string;
  /** Lines it will pay for, in its month. */
  picks?: LoanPick[];
}

export function expectedLoanIn(d: Draft, v: { name: string; lender: string; notes: string; amount: number; date: Date; walletId: string | null; sure: number; repayments?: { date: Date; amount: number }[] }, currency: string): string {
  const id = crypto.randomUUID();
  const day = dayFromDate(v.date);
  d.addBasket({ id, type: 'debt', name: v.name, currency, status: 'planned', startsOn: day, notes: v.notes.trim() || null, debt: { direction: 'owe', toYourself: false, with: v.lender.trim() || null, interest: null, priority: 'Medium', confidence: v.sure } });
  const line = sideLine(d, id, 'in');
  d.setItem(line, { amounts: [{ from: ALWAYS, amount: v.amount }], dueDate: day, toWalletId: v.walletId });
  sideLine(d, id, 'out');
  for (const r of v.repayments ?? []) datedLine(d, id, { day: dayFromDate(r.date), amount: r.amount, walletId: v.walletId, note: '' });
  return id;
}

export async function addExpectedLoan(_uid: string, v: ExpectedDraft, ctx: CurrencyContext): Promise<string> {
  const d = new Draft();
  const id = expectedLoanIn(d, { ...v, name: loanName(v.name, v.lender), sure: v.confirmed ? 100 : 70 }, ctx.base);
  for (const p of v.picks ?? []) setSources(d, p.itemId, monthOf(dayFromDate(v.date)), [{ lineId: debtFundingKey(id), amount: null }], 'month');
  await d.save();
  return id;
}

/** What pays for a line in a month now, as the forms say it. */
function sharesNow(d: Draft, itemId: string, month: string): { lineId: string; amount: number | null }[] {
  const due = duesOf(d.book, d.itemOf(itemId), `${month}-31`).dues.find((x) => (x.period ? x.period.slice(0, 7) : x.due?.slice(0, 7)) === month);
  return (due?.paidBy ?? []).flatMap((p) => {
    const b = d.hasItem(p.itemId) ? d.basketOf(d.itemOf(p.itemId).basketId) : null;
    return b ? [{ lineId: b.type === 'debt' ? debtFundingKey(b.id) : b.type === 'investment' ? `investment:${b.id}` : p.itemId, amount: p.amount }] : [];
  });
}

/** Changes what an expected loan pays for in its month, line by line. */
export async function setLoanPurpose(_uid: string, debtId: string, month: string, change: { add: LoanPick[]; remove: LoanPick[] }): Promise<void> {
  const key = debtFundingKey(debtId);
  const d = new Draft();
  for (const p of change.add) setSources(d, p.itemId, month, [{ lineId: key, amount: null }], 'month');
  for (const p of change.remove) setSources(d, p.itemId, month, sharesNow(d, p.itemId, month).filter((s) => s.lineId !== key), 'month');
  await d.save();
}

export { debtFundingKey };

/** The money of an expected loan came: it is a debt from now on. */
export function loanArrived(d: Draft, id: string, got: { amount: number; date: Date; accountId: string }): void {
  const b = d.basketOf(id);
  if (b.status !== 'planned') throw new Refused('This plan has already been settled.');
  const at = when(got.date);
  const line = sideLine(d, id, 'in');
  d.setBasket(id, { status: 'active', startsOn: at.day, debt: { ...b.debt!, confidence: null } });
  d.setItem(line, { amounts: [], dueDate: null, toWalletId: got.accountId });
  d.addEntry({ type: 'in', ...at, amount: got.amount, toWalletId: got.accountId, sourceItemId: line, description: `Loan received: ${b.name}`, ...inCurrency(d, { walletId: got.accountId, itemId: line, amount: got.amount, day: at.day }) });
}

/** "It came in": records the money in the wallet and the loan becomes a debt. */
export async function loanCameIn(_uid: string, id: string, got: { amount: number; date: Date; accountId: string }, _ctx?: CurrencyContext): Promise<void> {
  const d = new Draft();
  loanArrived(d, id, got);
  await d.save();
}

export async function loanNotComing(_uid: string, id: string): Promise<void> {
  const d = new Draft();
  d.setBasket(id, { status: 'did_not_happen' });
  for (const i of openDated(d, id)) d.setItem(i.id, { visibility: 'deleted' });
  await d.save();
}

/** Removes it, and the lines it paid for in its month wait for another income. */
export async function removeExpectedLoan(_uid: string, id: string, _ctx?: CurrencyContext, funded: LoanPick[] = []): Promise<void> {
  const d = new Draft();
  const due = d.itemsIn(id).find((i) => i.direction === 'in')?.dueDate ?? todayHere();
  for (const p of funded) setSources(d, p.itemId, monthOf(due), sharesNow(d, p.itemId, monthOf(due)).filter((s) => s.lineId !== debtFundingKey(id)), 'month');
  d.setBasket(id, { visibility: 'deleted' });
  await d.save();
}

export type { Basket };
