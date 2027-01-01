// Saving baskets and their lines. A basket and the lines it starts with are
// one save. Delete hides a basket with what was recorded in it, and Undo (or
// Settings, archived baskets) brings it back.

import { byMonth, monthOf, lastDay, type Basket, type BasketType } from '@/src/core/ledger';
import { everyOf } from '@/src/core/ledger/move/schedule';
import { Refused } from '@/src/core/ledger/store';
import type { CreateBucketInput as OldBucketInput, CreateBucketLineItemInput as OldLineInput } from '@/src/core/shared/firestore/aggregation';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import type { FirestoreBucket } from '@/src/core/shared/firestore/types';
import type { BasketItemSource, SavingsPlan } from '../model/baskets';
import { itemInputsOf, savingAutomation, savingEach, type BasketDraft } from '../model/basketForm';
import { dayFromDate, Draft, sideLine, sourceLine, todayHere } from './ledgerDraft';
import { addLine, editLine, setPlan, setUntil, type LineInput } from './planDraft';

export type CreateBucketInput = OldBucketInput;
export type CreateBucketLineItemInput = OldLineInput & Pick<LineInput, 'behaviour' | 'spendDays'>;

const TYPE: Record<string, BasketType> = { Expense: 'spending', Income: 'income', Savings: 'savings', Transfer: 'transfer' };
const FREQUENCY = { Daily: 'Daily', Weekly: 'Weekly', Monthly: 'Monthly', Quarterly: 'Quarterly', Yearly: 'Yearly', Custom: 'Monthly' } as const;

function basketFields(d: Draft, input: CreateBucketInput): Partial<Basket> & { type: BasketType; name: string; currency: string } {
  const type: BasketType = input.investment ? 'investment' : (TYPE[input.type] ?? 'spending');
  const first = input.startMonth ? `${input.startMonth}-01` : `${monthOf(todayHere())}-01`;
  const cadence = input.cadence ?? (input.repeats === 'monthly' ? 'Monthly' : input.repeats === 'once' ? 'Once' : input.kind === 'Fixed' ? 'Monthly' : 'Once');
  const how = cadence === 'Once' ? null : everyOf(FREQUENCY[cadence], 1, cadence === 'Custom' ? input.cadenceRule : null, first);
  if (cadence !== 'Once' && !how) throw new Refused('Dredda cannot repeat it that way. Choose another rhythm.');
  const end = input.deadline ? dayFromDate(input.deadline) : null;
  return {
    type,
    name: input.name.trim(),
    description: input.description.trim() || null,
    currency: input.currency,
    repeat: how ? [{ from: first, every: how.every, days: how.days, until: null }] : [],
    startsOn: input.startMonth ? first : null,
    endsOn: type !== 'savings' && how && end ? (byMonth(how.every) ? lastDay(monthOf(end)) : end) : null,
    target: type === 'savings' && (input.targetAmount || end) ? { amount: input.targetAmount ?? null, by: end } : null,
    defaults: { categoryId: input.categoryId ?? null, walletId: input.defaultPaidFrom?.startsWith('account:') ? input.defaultPaidFrom.slice(8) : null, sourceItemId: sourceLine(d, input.defaultLineId ?? input.fundingLineId) },
  };
}

/** A new basket and the lines it starts with, together. */
export async function createBasket(_uid: string, input: CreateBucketInput, items: CreateBucketLineItemInput[]): Promise<string> {
  const d = new Draft();
  const id = makeBasketIn(d, input, items);
  await d.save();
  return id;
}

export function makeBasketIn(d: Draft, input: CreateBucketInput, items: CreateBucketLineItemInput[]): string {
  const b = d.addBasket({ id: crypto.randomUUID(), ...basketFields(d, input) });
  for (const item of items) addLine(d, b.id, item as LineInput);
  // Money is kept for a line, so a goal always has one.
  if (b.type === 'savings' && !items.length) sideLine(d, b.id, 'hold');
  return b.id;
}

/** Add a line, or save changes to one. */
export async function saveBasketItem(_uid: string, basketId: string, _kind: 'Fixed' | 'Variable', itemId: string | null, input: CreateBucketLineItemInput): Promise<string> {
  const d = new Draft();
  const id = itemId ?? addLine(d, basketId, input as LineInput);
  if (itemId) editLine(d, itemId, input as LineInput);
  await d.save();
  return id;
}

/** Delete a line with nothing recorded against it. */
export async function removeBasketItem(_uid: string, _basketId: string, itemId: string): Promise<void> {
  const d = new Draft();
  if (d.book.entriesFor.get(itemId)?.length || d.book.entriesFrom.get(itemId)?.length) throw new Refused('Money was recorded against this. Archive it instead, or move its entries first.');
  d.setItem(itemId, { visibility: 'deleted' });
  await d.save();
}

/** What a saved basket holds, as the edit form takes it. */
export function savedBucketInput(b: FirestoreBucket): CreateBucketInput {
  const keep = <K extends keyof FirestoreBucket>(k: K) => (b[k] === undefined ? {} : { [k]: b[k] });
  return {
    name: b.name,
    description: b.description ?? '',
    deadline: b.deadline?.toDate() ?? null,
    currency: b.currency,
    kind: b.kind ?? 'Variable',
    type: b.type ?? 'Expense',
    ...keep('categoryId'),
    ...keep('startMonth'),
    ...keep('repeats'),
    ...keep('defaultPaidFrom'),
    ...keep('automationDefault'),
    ...keep('targetAmount'),
    ...keep('cadence'),
    ...keep('cadenceRule'),
    ...keep('investment'),
  } as CreateBucketInput;
}

/** `past`: the expenses it already holds become investments too, one for each line. */
export async function editBasket(_uid: string, basketId: string, input: CreateBucketInput, past?: { currency: string } | null): Promise<void> {
  const d = new Draft();
  const { defaults, ...fields } = basketFields(d, input);
  const was = d.basketOf(basketId);
  const turned = fields.type === 'investment' && was.type !== 'investment';
  // Its lines keep their own rhythm. One that followed the basket keeps the one it had.
  for (const i of d.itemsIn(basketId)) if (i.repeat === null && was.repeat.length) d.setItem(i.id, { repeat: was.repeat });
  d.setBasket(basketId, { ...fields, defaults: { ...was.defaults, ...Object.fromEntries(Object.entries(defaults!).filter(([, v]) => v)) }, ...(turned ? { investment: { runBy: null, capitalBackOn: null, closed: null } } : {}), ...(fields.type === 'savings' && !was.savings ? { savings: { how: 'whenever' as const, floor: null, share: null } } : {}) });
  if (past && turned) for (const i of d.itemsIn(basketId)) if (i.direction === 'out' && d.book.entriesFor.get(i.id)?.length) investedLine(d, i.id);
  await d.save();
}

/**
 * A line of a basket that holds investments is an investment of its own once
 * money goes into it: the line moves inside it, and keeps its ID, so nothing
 * linked to it changes.
 */
export function investedLine(d: Draft, itemId: string): void {
  const i = d.itemOf(itemId);
  const outer = d.basketOf(i.basketId);
  if (outer.type !== 'investment' || d.itemsIn(outer.id).some((x) => x.direction === 'in')) return;
  const first = d.book.entriesFor.get(itemId)?.[0]?.day ?? todayHere();
  const b = d.addBasket({ id: crypto.randomUUID(), type: 'investment', name: i.name, currency: outer.currency, insideId: outer.id, startsOn: first });
  d.setItem(itemId, { basketId: b.id, repeat: i.repeat ?? outer.repeat });
  sideLine(d, b.id, 'in');
}

const show = async (id: string, visibility: Basket['visibility']) => {
  const d = new Draft();
  d.setBasket(id, { visibility });
  await d.save();
};

/** Delete is an archive: what was paid stays, and Undo brings it back. */
export const deleteBasket = (_uid: string, basketId: string): Promise<void> => show(basketId, 'archived');

/** A basket with nothing recorded against it goes, with its lines. */
export async function deleteEmptyBasket(_uid: string, basketId: string): Promise<void> {
  const d = new Draft();
  const items = d.book.items.filter((i) => i.basketId === basketId);
  if (items.some((i) => d.book.entriesFor.get(i.id)?.length || d.book.entriesFrom.get(i.id)?.length)) throw new Refused('Money was recorded in this basket, so it can only be archived.');
  for (const i of items) if (i.visibility !== 'deleted') d.setItem(i.id, { visibility: 'deleted' });
  for (const b of d.book.inside.get(basketId) ?? []) d.setBasket(b.id, { insideId: null });
  d.setBasket(basketId, { visibility: 'deleted' });
  await d.save();
}

export const undoDeleteBasket = (_uid: string, basketId: string): Promise<void> => show(basketId, 'visible');

/** Fixed or variable on the list, as people chose it; 'auto' leaves it to Dredda. */
export async function setAmountsKind(_uid: string, basketId: string, choice: 'auto' | 'fixed' | 'variable'): Promise<void> {
  const d = new Draft();
  d.setBasket(basketId, { fixed: choice === 'auto' ? null : choice });
  await d.save();
}

/** A goal's plan: what is already set aside, and how it grows. */
export async function setSavingsPlan(_uid: string, basketId: string, plan: SavingsPlan): Promise<void> {
  const d = new Draft();
  const s = plan.start;
  const share = s && s.mode !== 'amount' ? { walletId: s.walletId, percent: s.mode === 'all' ? 100 : s.value } : null;
  d.setBasket(basketId, { savings: { how: ({ schedule: 'regular', by_date: 'by_date', whenever: 'whenever' } as const)[plan.growth], floor: plan.floor, share } });
  // An amount already there is money kept for it, once.
  const id = `saved:${basketId}`;
  const had = d.book.entries.find((e) => e.id === id);
  if (s?.mode === 'amount' && s.value > 0) {
    if (had) d.setEntry(id, { status: 'active', amount: s.value, fromWalletId: s.walletId, toWalletId: s.walletId });
    else d.addEntry({ id, type: 'set_aside', day: todayHere(), amount: s.value, fromWalletId: s.walletId, toWalletId: s.walletId, forItemId: sideLine(d, basketId, 'hold'), description: 'Already set aside' });
  } else if (had?.status === 'active') d.setEntry(id, { status: 'deleted' });
  await d.save();
}

/** Income: the days it arrives between, or null for a set day. */
export async function setIncomeWindow(_uid: string, basketId: string, window: { from: number; to: number } | null): Promise<void> {
  const d = new Draft();
  d.setBasket(basketId, { income: window ? { arrivesFromDay: window.from, arrivesToDay: window.to } : null });
  await d.save();
}

/** The last month a line applies, or no end. */
export async function setItemUntil(_uid: string, _basketId: string, itemId: string, until: string | null): Promise<void> {
  const d = new Draft();
  setUntil(d, itemId, until);
  await d.save();
}

/** A goal's monthly saving kept in step with its plan (James, 27 December 2026):
 *  "By a date" plans what each month needs, from this month on; with no saving
 *  yet, one is made. Whenever I can plans nothing, so it is left alone. */
export async function syncSavingsItem(_uid: string, basket: { id: string; cadence: CadenceBasket | null }, items: BasketItemSource[], draft: BasketDraft, saved: number, month: string, savingsCategoryId: string | null): Promise<void> {
  if (draft.kind !== 'savings' || draft.growth === 'whenever') return;
  const d = new Draft();
  const live = items.filter((i) => d.hasItem(i.id) && d.itemOf(i.id).visibility === 'visible' && !((i as { retiredAfter?: string | null }).retiredAfter && (i as { retiredAfter?: string | null }).retiredAfter! < month));
  const remind = Boolean(savingAutomation(draft));
  if (!live.length) {
    const start = draft.startMonth && draft.startMonth > month ? draft.startMonth : month;
    const [input] = itemInputsOf({ ...draft, startMonth: start, each: draft.growth === 'by_date' ? String(savingEach(draft, saved, month)) : draft.each }, savingsCategoryId);
    if (input) addLine(d, basket.id, input as LineInput);
  }
  for (const i of live) {
    if (draft.growth === 'by_date') {
      const each = savingEach(draft, saved, month) / live.length;
      if (each > 0.5) setPlan(d, i.id, month, { amount: Math.ceil(each) }, 'future');
    }
    d.setItem(i.id, { remind });
  }
  await d.save();
}
