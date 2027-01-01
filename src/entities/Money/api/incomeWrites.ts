// What people do with an income: say what it pays for, note money that
// might come in, record it once it arrives, stop it, or make it an
// investment. Each action is one save, and gives back its Undo.

import { ALWAYS, dayIn, monthOf, type Entry, type Item } from '@/src/core/ledger';
import { openLedger } from '@/src/core/ledger/client';
import { OTHER_INCOME } from '@/src/core/ledger/move/convert';
import { Refused } from '@/src/core/ledger/store';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { debtFundingKey } from '@/src/core/shared/budget/funding';
import { investmentLineKey } from '@/src/core/shared/budget/otherIncome';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import type { PlannedDebtConfidence } from '@/src/core/shared/firestore/types';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import { changeFor, fitRepayments, forLine, storedShares, type PlanChange, type PlanItem } from '../model/incomePlanning';
import { loanName } from '../model/debts';
import { expectedLoanIn, loanArrived } from './debtWrites';
import { makeInvestment, returnIn, type InvestmentDraft, type PastReturn } from './investmentWrites';
import { backSide, dayFromDate, Draft, inCurrency, sideLine, todayHere, when, type Undo } from './ledgerDraft';
import { setPlan, setSources, setUntil, skip, repeats, startingOn } from './planDraft';

export type PlanScope = 'month' | 'future';

const sharesBefore = (item: PlanItem) => storedShares(item.funding, item.planned);
/** A month's plan as the line keeps it: for one month the whole of it, from a month on each time. */
const each = (i: PlanItem, n: number, scope: PlanScope) => (scope === 'future' && i.occurrences > 1 ? n / i.occurrences : n);

/** What an income pays for, in what the action saves: this month only, or from this month on, until a month when one is given. */
function planIn(d: Draft, input: { month: string; scope: PlanScope; until: string | null; changes: PlanChange[] }): void {
  const { month, scope, until, changes } = input;
  const list = changes.filter((c) => d.hasItem(c.item.itemId));
  for (const c of list) {
    if (c.raiseTo !== null) setPlan(d, c.item.itemId, month, { amount: each(c.item, c.raiseTo, scope) }, scope);
    setSources(d, c.item.itemId, month, c.entries, scope);
  }
  // After the last month, everything is as it was. A one-time item has no later months.
  const later = until && scope === 'future' ? addMonths(until, 1) : null;
  if (!later) return;
  for (const c of list.filter((x) => x.item.recurring)) {
    if (c.raiseTo !== null) setPlan(d, c.item.itemId, later, { amount: each(c.item, c.item.planned, 'future') }, 'future');
    setSources(d, c.item.itemId, later, sharesBefore(c.item), 'future');
  }
}

/** Saves what an income pays for. */
export async function saveIncomePlan(_uid: string, input: { month: string; scope: PlanScope; until: string | null; changes: PlanChange[] }): Promise<Undo> {
  const d = new Draft();
  planIn(d, input);
  return d.save();
}

/** Stands for an income that is not saved yet, in the plan typed for it. */
export const NEW_LINE = 'new-income';

export interface ForecastDraft {
  amount: number;
  date: Date;
  walletId: string | null;
  confidence: PlannedDebtConfidence;
  /** What it would pay for, with NEW_LINE as its income. */
  changes: PlanChange[];
}

const SURE: Record<PlannedDebtConfidence, number> = { confirmed: 100, likely: 70, uncertain: 30 };

/** Links a new forecast to what it would pay for, in its month only. */
const planForecast = (d: Draft, lineId: string, f: ForecastDraft) => planIn(d, { month: monthKeyOf(f.date), scope: 'month', until: null, changes: forLine(f.changes, NEW_LINE, lineId) });

/** A loan that might come in: nothing is owed and nothing is counted until it arrives. */
async function addLoanForecastWrite(_uid: string, f: ForecastDraft & { lender: string; repayments: { date: Date; amount: number }[] }, ctx: CurrencyContext): Promise<string> {
  const d = new Draft();
  const key = debtFundingKey(expectedLoanIn(d, { name: loanName('', f.lender), lender: f.lender, notes: '', amount: f.amount, date: f.date, walletId: f.walletId, sure: SURE[f.confidence], repayments: f.repayments }, ctx.base));
  planForecast(d, key, f);
  await d.save();
  return key;
}
export const addLoanForecast = guardWrite('addLoanForecast', addLoanForecastWrite);

/** Where income kept outside a basket of its own lives. Made the first time. */
function otherIncome(d: Draft): string {
  if (!d.book.basket.has(OTHER_INCOME)) d.addBasket({ id: OTHER_INCOME, type: 'income', name: 'Other income', currency: d.book.ledger.homeCurrency });
  else if (d.basketOf(OTHER_INCOME).visibility !== 'visible') d.setBasket(OTHER_INCOME, { visibility: 'visible' });
  return OTHER_INCOME;
}

/** Any other money that might come in: an income of its own, marked as a forecast. */
async function addIncomeForecastWrite(_uid: string, f: ForecastDraft & { name: string }, _ctx: CurrencyContext): Promise<string> {
  const d = new Draft();
  const line = d.addItem({ id: crypto.randomUUID(), basketId: otherIncome(d), name: f.name.trim(), direction: 'in', repeat: [], dueDate: dayFromDate(f.date), amounts: [{ from: ALWAYS, amount: f.amount }], toWalletId: f.walletId, incomeKind: 'other', certainty: { is: 'forecast', percent: SURE[f.confidence] } });
  planForecast(d, line.id, f);
  await d.save();
  return line.id;
}
export const addIncomeForecast = guardWrite('addIncomeForecast', addIncomeForecastWrite);

const oneTime = (items: PlanItem[]) => items.filter((i) => !i.recurring && i.actual <= 0.5);
/** After a forecast moved to another month: what repeats stays where it is, and waits for it no more. The one-time things move with it. */
function movePlans(d: Draft, id: string, from: string, to: string, items: PlanItem[]): void {
  if (from === to) return;
  for (const i of oneTime(items)) if (d.hasItem(i.itemId)) d.setItem(i.itemId, { dueDate: dayIn(to, (i.dueDates[0] ?? i.due)?.getDate() ?? 1) });
  for (const i of items.filter((x) => x.recurring)) if (d.hasItem(i.itemId)) setSources(d, i.itemId, from, changeFor(i, id, 0).entries, 'month');
}

/** It arrived: the money goes into the wallet, a loan becomes a debt, and its plan is fitted to what came. */
export async function forecastArrived(
  _uid: string,
  f: { debtId: string | null; id: string; name: string; expectedOn: Date; repayments: { date: Date; amount: number }[] },
  got: { amount: number; date: Date; walletId: string },
  plan: { items: PlanItem[]; changes: PlanChange[] },
  _ctx?: CurrencyContext,
): Promise<void> {
  const d = new Draft();
  const month = monthKeyOf(f.expectedOn);
  const came = monthKeyOf(got.date);
  planIn(d, { month, scope: 'month', until: null, changes: plan.changes });
  // A later month: the one-time things it pays for move there with it.
  if (came > month) movePlans(d, f.id, month, came, plan.items);
  if (f.debtId) {
    fitDated(d, f.debtId, f.repayments, got.amount);
    loanArrived(d, f.debtId, { amount: got.amount, date: got.date, accountId: got.walletId });
  } else {
    const at = when(got.date);
    d.setItem(f.id, { certainty: null, amounts: [{ from: ALWAYS, amount: got.amount }], dueDate: at.day, toWalletId: got.walletId });
    d.addEntry({ type: 'in', ...at, amount: got.amount, toWalletId: got.walletId, sourceItemId: f.id, description: f.name, incomeKind: 'other', ...inCurrency(d, { walletId: got.walletId, itemId: f.id, amount: got.amount, day: at.day }) });
  }
  await d.save();
}

/** A loan's dated repayments, once it brings in more or less than was expected. */
function fitDated(d: Draft, debtId: string, was: { date: Date; amount: number }[], arrived: number): void {
  if (!was.length) return;
  const fit = fitRepayments(was, arrived);
  const lines = d.itemsIn(debtId).filter((i) => i.direction === backSide(d, debtId) && i.dueDate).sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1));
  const like = lines[0];
  fit.forEach((r, n) => {
    const own: Partial<Item> = { amounts: [{ from: ALWAYS, amount: r.amount }], dueDate: dayFromDate(r.date) };
    if (lines[n]) d.setItem(lines[n].id, own);
    else if (like) d.addItem({ ...like, ...own, id: crypto.randomUUID() });
  });
  for (const extra of lines.slice(fit.length)) d.setItem(extra.id, { visibility: 'deleted' });
}

/** It comes later: its day changes, and the one-time things it pays for move with it. */
export async function forecastLater(_uid: string, f: { debtId: string | null; id: string; expectedOn: Date }, to: Date, items: PlanItem[]): Promise<void> {
  const d = new Draft();
  d.setItem(f.debtId ? sideLine(d, f.debtId, 'in') : f.id, { dueDate: dayFromDate(to) });
  if (f.debtId) d.setBasket(f.debtId, { startsOn: dayFromDate(to) });
  movePlans(d, f.id, monthKeyOf(f.expectedOn), monthKeyOf(to), items);
  await d.save();
}

/** It is not coming. What it would have paid for stays, waiting for another income, or comes out for that month. */
export async function forecastNotComing(_uid: string, f: { debtId: string | null; id: string; expectedOn: Date }, plan: { changes: PlanChange[]; takeOut: boolean }): Promise<void> {
  const d = new Draft();
  const month = monthKeyOf(f.expectedOn);
  planIn(d, { month, scope: 'month', until: null, changes: plan.changes });
  if (plan.takeOut) for (const c of plan.changes) if (d.hasItem(c.item.itemId)) takeOut(d, c.item.itemId, month);
  if (f.debtId) d.setBasket(f.debtId, { status: 'did_not_happen' });
  else d.setItem(f.id, { visibility: 'archived' });
  await d.save();
}
const takeOut = (d: Draft, itemId: string, month: string) => (repeats(d, d.itemOf(itemId)) ? skip(d, itemId, month) : d.setItem(itemId, { visibility: 'archived' }));

/** It stops after a month. What came in stays. */
function stop(d: Draft, id: string, lastMonth: string): void {
  if (repeats(d, d.itemOf(id))) setUntil(d, id, lastMonth);
  else d.setItem(id, { visibility: 'archived' });
}

export async function stopIncome(_uid: string, income: { id: string; bucketId: string | null; amount: number }, lastMonth: string): Promise<Undo> {
  const d = new Draft();
  stop(d, income.id, lastMonth);
  return d.save();
}

/** Money that came in from a line that no return of an investment answers yet. */
const cameFrom = (id: string) => openLedger().book.active.filter((e) => e.type === 'in' && !e.refund && e.sourceItemId === id);

/** Past payments become returns of an investment, in parts a save can take. Each keeps its wallet, amount and day. */
async function asReturns(list: Entry[], investmentId: string, answers?: Map<string, string>): Promise<Undo[]> {
  const undos: Undo[] = [];
  for (let n = 0; n < list.length; n += 8) {
    const d = new Draft();
    const line = sideLine(d, investmentId, 'in');
    for (const e of list.slice(n, n + 8)) d.setEntry(e.id, { sourceItemId: line, sourcePeriods: answers?.get(e.id) ? [answers.get(e.id)!] : [], incomeKind: null });
    undos.push(await d.save());
  }
  return undos;
}

const backwards = (undos: Undo[]): Undo => async () => {
  for (const undo of [...undos].reverse()) await undo();
};

/**
 * An income becomes an investment. The investment is made with what was put
 * in; the money that already came in can count as its returns; from `from`
 * on its plan is paid by the investment, and the old income stops the month
 * before. Wallets and past entries keep their amounts.
 */
export async function turnIntoInvestment(
  _uid: string,
  income: { id: string; bucketId: string | null; amount: number },
  input: {
    draft: InvestmentDraft;
    countPast: boolean;
    /** The expected day each past payment answers (model/pastReturns.ts); one with none is an extra. */
    answers?: Map<string, string>;
    /** Past returns that came in and were never recorded, for a wallet. */
    add?: PastReturn[];
    from: string;
    plan: PlanItem[];
  },
  ctx: CurrencyContext,
): Promise<{ id: string; undo: Undo }> {
  const past = input.countPast ? cameFrom(income.id) : [];
  const d = new Draft();
  const id = makeInvestment(d, input.draft, ctx.base);
  for (const r of (input.add ?? []).slice(0, 6)) returnIn(d, { id, name: input.draft.name.trim() }, r);
  planPaidBy(d, input.plan, income.id, investmentLineKey(id), input.from);
  stop(d, income.id, addMonths(input.from, -1));
  const undos = [await d.save()];
  for (let n = 6; n < (input.add?.length ?? 0); n += 8) {
    const more = new Draft();
    for (const r of input.add!.slice(n, n + 8)) returnIn(more, { id, name: input.draft.name.trim() }, r);
    undos.push(await more.save());
  }
  undos.push(...(await asReturns(past, id, input.answers)));
  return { id, undo: backwards(undos) };
}

/** What one income was paying for is paid by another from a month on. */
function planPaidBy(d: Draft, plan: PlanItem[], was: string, now: string, from: string): void {
  for (const item of plan) if (d.hasItem(item.itemId)) setSources(d, item.itemId, from, storedShares(item.funding.map((f) => (f.lineId === was ? { ...f, lineId: now } : f)), item.planned), 'future');
}

/** What Edit income changes on an income kept outside baskets (issue 25). */
export interface IncomeLineEdit {
  name: string;
  amount: number;
  /** One time (on `expectedOn`) or every month (on its day). */
  often: 'once' | 'month';
  expectedOn: Date | null;
  walletId: string;
}

/** Edits an income kept outside baskets. Months with their own amount keep it, and so do the months gone by. */
export async function editIncomeLine(_uid: string, id: string, edit: IncomeLineEdit): Promise<void> {
  const d = new Draft();
  const i = d.itemOf(id);
  const month = monthOf(todayHere());
  const day = edit.expectedOn ? dayFromDate(edit.expectedOn) : null;
  const was = repeats(d, i);
  d.setItem(id, { name: edit.name.trim(), toWalletId: edit.walletId || null });
  if (edit.often === 'once') d.setItem(id, { repeat: [], dueDate: day, amounts: [{ from: ALWAYS, amount: edit.amount }] });
  else if (!was) d.setItem(id, { repeat: [{ from: day ?? `${month}-01`, every: 'month', days: [day ? Number(day.slice(8)) : 1], until: null }], dueDate: null, amounts: [{ from: ALWAYS, amount: edit.amount }] });
  else {
    const used = cameFrom(id).some((e) => e.month < month);
    d.setItem(id, { amounts: used ? startingOn(i.amounts, { from: `${month}-01`, amount: edit.amount }) : [{ from: ALWAYS, amount: edit.amount }] });
    const last = d.itemOf(id).repeat?.at(-1);
    if (day && last && last.every === 'month' && last.days[0] !== Number(day.slice(8))) setPlan(d, id, month, { day: Number(day.slice(8)) }, 'future');
  }
  await d.save();
}

/**
 * Archives an income that money was recorded against (issue 25): it stops
 * after the last month money came in (never later than this month), so it
 * leaves the months ahead and moves to Stopped, and what came in stays.
 */
export async function archiveIncome(uid: string, income: { id: string; bucketId: string | null; amount: number }, lastIn: Date | null, now: Date): Promise<Undo> {
  const current = monthKeyOf(now);
  const last = lastIn ? monthKeyOf(lastIn) : addMonths(current, -1);
  return stopIncome(uid, income, last > current ? current : last);
}

/** Deletes an income set up by mistake (issue 25). Only when nothing was recorded against it. */
export async function deleteIncome(_uid: string, income: { id: string; bucketId: string | null }): Promise<void> {
  if (openLedger().book.active.some((e) => e.sourceItemId === income.id || e.forItemId === income.id)) throw new Refused('Money was recorded against this income. Stop it instead.');
  const d = new Draft();
  d.setItem(income.id, { visibility: 'deleted' });
  await d.save();
}

/** Removes a forecast added by mistake. What it would have paid for waits for another income. */
export async function archiveForecast(_uid: string, f: { debtId: string | null; id: string; date: Date }, items: PlanItem[], _ctx?: CurrencyContext): Promise<void> {
  const d = new Draft();
  for (const i of items) if (d.hasItem(i.itemId)) setSources(d, i.itemId, monthKeyOf(f.date), changeFor(i, f.id, 0).entries, 'month');
  if (f.debtId) d.setBasket(f.debtId, { visibility: 'deleted' });
  else d.setItem(f.id, { visibility: 'deleted' });
  await d.save();
}

/**
 * Joins an income into an investment that already exists (James, 28
 * December 2026: an income and the investment made for the same money were
 * counted twice). Every payment that came in from the income becomes a
 * return of the investment (on the due day `answers` gives, or an extra
 * one), what the income was paying for is paid by the investment from
 * `from` on, and the income is deleted.
 */
export async function joinIncomeIntoInvestment(
  _uid: string,
  income: { id: string; bucketId: string | null },
  investmentId: string,
  input: { answers: Map<string, string>; from: string; plan: PlanItem[] },
  _ctx?: CurrencyContext,
): Promise<{ moved: number }> {
  const past = cameFrom(income.id);
  await asReturns(past, investmentId, input.answers);
  const d = new Draft();
  planPaidBy(d, input.plan, income.id, investmentLineKey(investmentId), input.from);
  d.setItem(income.id, { visibility: 'deleted' });
  await d.save();
  return { moved: past.length };
}
