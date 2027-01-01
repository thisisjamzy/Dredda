// The basket forms (design page Forms, sections 7 to 9): New basket in
// three kinds (things to pay for, money coming in, something to save for),
// a basket item, and Edit basket. Drafts hold what is typed; these turn
// them into Dreda's own bucket and line item inputs. Pure: tested in
// test/moneyBasketForm.test.ts.

import type { Behaviour } from '@/src/core/ledger';
import type { BasketCadence, Frequency, IncomeMode } from '@/src/core/shared/firestore/types';
import type { CreateBucketInput, CreateBucketLineItemInput } from '@/src/core/shared/firestore/aggregation';
import { amountOf } from './wallets';
import { amount as group } from './format';
import { monthlyToReach, monthWord, type SavingsPlan } from './baskets';

export type BasketKindChoice = 'expense' | 'income' | 'savings';
export type HowOften = 'once' | 'day' | 'week' | 'month' | 'quarter' | 'year';
export type SaveOften = 'week' | 'twice' | 'month';

export const KIND_CHOICES: { value: BasketKindChoice; title: string; note: string }[] = [
  { value: 'expense', title: 'Things to pay for', note: 'Bills, a trip, school, a party' },
  { value: 'income', title: 'Money coming in', note: 'Salary, sales, rent you collect' },
  { value: 'savings', title: 'Something to save for', note: 'A goal, kept in a savings wallet' },
];

export const OFTEN_CHOICES: { value: HowOften; label: string }[] = [
  { value: 'once', label: 'One time' },
  { value: 'day', label: 'Every day' },
  { value: 'week', label: 'Every week' },
  { value: 'month', label: 'Every month' },
  { value: 'quarter', label: 'Every 3 months' },
  { value: 'year', label: 'Every year' },
];

export const SAVE_OFTEN_CHOICES: { value: SaveOften; label: string }[] = [
  { value: 'week', label: 'Every week' },
  { value: 'twice', label: 'Twice a month' },
  { value: 'month', label: 'Every month' },
];

const CADENCE: Record<HowOften, BasketCadence> = { once: 'Once', day: 'Daily', week: 'Weekly', month: 'Monthly', quarter: 'Quarterly', year: 'Yearly' };
const OFTEN_OF: Partial<Record<BasketCadence, HowOften>> = { Once: 'once', Daily: 'day', Weekly: 'week', Monthly: 'month', Quarterly: 'quarter', Yearly: 'year' };

export interface ItemDraft {
  key: string;
  /** Set when editing an item that is saved. */
  id: string | null;
  name: string;
  amount: string;
  categoryId: string | null;
  /** yyyy-MM-dd, or '' for no date. */
  due: string;
  walletId: string | null;
  notes: string;
  /** How often this item repeats (James, 27 December 2026): like its basket,
   *  or its own. Absent: a schedule the form cannot show, left as it is. */
  often?: ItemOften;
  /** The last month it applies (yyyy-MM), or '' for no end. */
  until?: string;
  /** "How do you spend this?" (issue 34). Spending only. */
  how?: Behaviour;
  /** Bit by bit: on which days. A list: 1 is Monday. */
  spendDays?: SpendDays;
}

export type SpendDays = 'working' | 'every' | 'any' | number[] | null;

export const HOW_SPENT: { value: Behaviour; title: string; note: string }[] = [
  { value: 'at_once', title: 'All at once', note: 'A bill, on its day' },
  { value: 'in_parts', title: 'In parts', note: 'A few payments until it is all paid' },
  { value: 'bit_by_bit', title: 'Bit by bit', note: 'Like food or transport. It is never late' },
  { value: 'if_needed', title: 'Only if needed', note: 'Kept ready, and fine if it is not used' },
];
export const SPEND_DAYS: { value: 'working' | 'every' | 'any' | 'some'; label: string }[] = [
  { value: 'working', label: 'Working days' },
  { value: 'every', label: 'Every day' },
  { value: 'some', label: 'Some days' },
  { value: 'any', label: 'Any day' },
];

export type ItemOften = 'basket' | 'once' | 'day' | 'week' | 'month' | 'quarter' | 'year';

export const ITEM_OFTEN_CHOICES: { value: ItemOften; label: string }[] = [
  { value: 'basket', label: 'Like the basket' },
  { value: 'once', label: 'One time' },
  { value: 'day', label: 'Every day' },
  { value: 'week', label: 'Every week' },
  { value: 'month', label: 'Every month' },
  { value: 'quarter', label: 'Every 3 months' },
  { value: 'year', label: 'Every year' },
];

const ITEM_FREQUENCY: Record<Exclude<ItemOften, 'basket'>, Frequency> = { once: 'Once', day: 'Daily', week: 'Weekly', month: 'Monthly', quarter: 'Quarterly', year: 'Yearly' };

/** The item's own schedule for a choice; null follows the basket. */
export function recurrenceOf(often: ItemOften): { frequency: Frequency; interval: number; rule: null } | null {
  return often === 'basket' ? null : { frequency: ITEM_FREQUENCY[often], interval: 1, rule: null };
}

/** The choice a saved schedule stands for, or undefined when the form cannot show it (custom rules, every day). */
export function oftenOf(r: { frequency: Frequency; interval?: number; rule?: string | null } | null | undefined): ItemOften | undefined {
  if (!r) return 'basket';
  if (r.rule) return undefined;
  const n = r.interval ?? 1;
  if (r.frequency === 'Once') return 'once';
  if (r.frequency === 'Daily' && n === 1) return 'day';
  if (r.frequency === 'Weekly' && n === 1) return 'week';
  if (r.frequency === 'Monthly' && n === 1) return 'month';
  if ((r.frequency === 'Monthly' && n === 3) || (r.frequency === 'Quarterly' && n === 1)) return 'quarter';
  if (r.frequency === 'Yearly' && n === 1) return 'year';
  return undefined;
}

export interface BasketDraft {
  kind: BasketKindChoice;
  name: string;
  often: HowOften;
  /** One time: the day it is needed by (yyyy-MM-dd). */
  neededBy: string;
  /** Where items are paid from (income: where the money goes). */
  walletId: string | null;
  /** yyyy-MM: the first month ('' when a saved basket never had one). */
  startMonth: string;
  /** yyyy-MM: the last month, or null for no end. */
  endMonth: string | null;
  items: ItemDraft[];
  /** Things to pay for: every expense in it is also money put into an investment. */
  invests: boolean;
  /** Fixed or variable on the list: auto lets Dredda work it out. */
  amountsKind: 'auto' | 'fixed' | 'variable';
  // Money coming in
  incomeMode: IncomeMode;
  each: string;
  /** Every week: 0 (Sunday) to 6. Every month or year: the day of the month. */
  expectedOn: number;
  categoryId: string | null;
  // Something to save for
  target: string;
  saveOften: SaveOften;
  fromId: string | null;
  toId: string | null;
  /** Income: it arrives between two days of the month (James, 24 December 2026). */
  windowOn: boolean;
  windowFrom: number;
  windowTo: number;
  /** How it grows (James, 24 December 2026): on a schedule, towards a date, or whenever there is money. */
  growth: 'schedule' | 'by_date' | 'whenever';
  /** By a date: yyyy-MM-dd. */
  byDate: string;
  /** Whenever: the least the wallet should hold ('' for none). */
  floor: string;
  /** Money already set aside for it, read from a wallet. */
  startOn: boolean;
  startWalletId: string | null;
  startMode: 'all' | 'amount' | 'percent';
  startValue: string;
  /** How the saving moves (James, 27 December 2026): taken automatically on the day, or moved by hand. */
  saveAuto: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKeyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKeyOfDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const dateOfDay = (day: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

let seq = 0;
export function emptyItem(walletId: string | null = null, categoryId: string | null = null): ItemDraft {
  seq += 1;
  return { key: `item-${seq}`, id: null, name: '', amount: '', categoryId, due: '', walletId, notes: '', often: 'basket', until: '' };
}

export function emptyBasket(kind: BasketKindChoice, now: Date): BasketDraft {
  return {
    kind,
    name: '',
    often: kind === 'income' ? 'month' : 'month',
    neededBy: '',
    walletId: null,
    startMonth: monthKeyOfDate(now),
    endMonth: null,
    items: [],
    invests: false,
    amountsKind: 'auto',
    windowOn: false,
    windowFrom: 24,
    windowTo: 5,
    growth: 'schedule',
    byDate: '',
    floor: '',
    startOn: false,
    startWalletId: null,
    startMode: 'all',
    startValue: '',
    saveAuto: false,
    incomeMode: 'lump_sum',
    each: '',
    expectedOn: kind === 'income' ? 28 : 1,
    categoryId: null,
    target: '',
    saveOften: 'month',
    fromId: null,
    toId: null,
  };
}

export interface BasketProblems {
  name: string | null;
  each: string | null;
  wallet: string | null;
  to: string | null;
  items: string | null;
}

/** What stops the basket step being saved, in plain words. */
export function basketProblems(d: BasketDraft, names: string[], exceptName?: string): BasketProblems {
  const name = d.name.trim();
  const taken = names.some((n) => n.trim().toLowerCase() === name.toLowerCase() && n.trim().toLowerCase() !== exceptName?.trim().toLowerCase());
  return {
    name: !name ? (d.kind === 'savings' ? 'Say what you are saving for.' : 'Give the basket a name.') : taken ? `You already have a basket called ${name}.` : null,
    each:
      d.kind === 'income' && amountOf(d.each) <= 0
        ? 'Say about how much comes in.'
        : d.kind === 'savings' && d.growth === 'schedule' && amountOf(d.each) <= 0
          ? 'Say how much you put aside each time.'
          : d.kind === 'savings' && d.growth === 'by_date' && (amountOf(d.target) <= 0 || !dateOfDay(d.byDate))
            ? 'Say how much you need and by when.'
            : d.kind === 'savings' && d.startOn && (!d.startWalletId || (d.startMode !== 'all' && amountOf(d.startValue) <= 0) || (d.startMode === 'percent' && amountOf(d.startValue) > 100))
              ? 'Say which wallet holds what is already set aside, and how much of it counts.'
              : null,
    wallet: d.kind === 'income' && !d.walletId ? 'Choose the wallet it goes into.' : d.kind === 'savings' && d.growth !== 'whenever' && !d.fromId ? 'Choose where the money comes from.' : null,
    to: d.kind === 'savings' && !d.toId ? 'Choose the savings wallet it is kept in.' : d.kind === 'savings' && d.toId === d.fromId ? 'Keep it in a different wallet from the one it comes from.' : null,
    items: null,
  };
}

export const hasProblem = (p: BasketProblems) => Object.values(p).some(Boolean);

export interface ItemProblems {
  name: string | null;
  amount: string | null;
}

export function itemProblems(i: ItemDraft): ItemProblems {
  return {
    name: i.name.trim() ? null : 'Say what it is.',
    amount: amountOf(i.amount) > 0 ? null : 'Type the amount.',
  };
}

/** Total of the items typed so far. */
export const itemsTotal = (items: ItemDraft[]) => items.reduce((s, i) => s + amountOf(i.amount), 0);

/** How many saves a month at this pace. */
const SAVES_A_MONTH: Record<SaveOften, number> = { week: 52 / 12, twice: 2, month: 1 };

/** "At this pace you reach 500 000 in June 2027." Null when it cannot be worked out. */
export function savingsForecast(d: BasketDraft, savedSoFar: number, now: Date): string | null {
  const target = amountOf(d.target);
  const each = amountOf(d.each);
  if (target <= 0 || each <= 0) return null;
  const left = Math.max(0, target - savedSoFar);
  if (left <= 0) return `You already have ${group(target)}.`;
  const months = Math.ceil(left / (each * SAVES_A_MONTH[d.saveOften]));
  const when = new Date(now.getFullYear(), now.getMonth() + months, 1);
  return `At this pace you reach ${group(target)} in ${monthWord(monthKeyOfDate(when), true)}.`;
}

/** The next date on or after `from` that falls on `weekday` (0 is Sunday). */
function nextWeekday(from: Date, weekday: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  return d;
}

const firstOf = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1);
};
const dayIn = (month: string, day: number) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, Math.min(day, new Date(y, m, 0).getDate()));
};

/** Dreda's bucket for the draft. */
export function bucketInputOf(d: BasketDraft, currency: string): CreateBucketInput {
  const cadence: BasketCadence = d.kind === 'savings' ? (d.saveOften === 'week' ? 'Weekly' : 'Monthly') : CADENCE[d.often];
  const once = cadence === 'Once';
  const end = d.endMonth ? new Date(firstOf(d.endMonth).getFullYear(), firstOf(d.endMonth).getMonth() + 1, 0) : null;
  return {
    name: d.name.trim(),
    description: '',
    deadline: once ? dateOfDay(d.neededBy) : d.kind === 'savings' && d.growth === 'by_date' ? dateOfDay(d.byDate) : end,
    currency,
    kind: once ? 'Variable' : 'Fixed',
    type: d.kind === 'income' ? 'Income' : d.kind === 'savings' ? 'Savings' : 'Expense',
    cadence,
    repeats: once ? 'once' : 'monthly',
    startMonth: d.startMonth || null,
    defaultPaidFrom: (d.kind === 'savings' ? d.fromId : d.walletId) ? `account:${d.kind === 'savings' ? d.fromId : d.walletId}` : null,
    categoryId: d.kind === 'income' ? d.categoryId : null,
    targetAmount: d.kind === 'savings' && amountOf(d.target) > 0 ? amountOf(d.target) : null,
    ...(d.kind === 'expense' && d.invests ? { investment: true } : {}),
  };
}

const ITEM_BASE = { description: '', priority: 'Medium' as const, necessity: 'MustHave' as const };

/** One item of a basket, as Dreda saves it. Items run on the basket's cadence, from their date. */
export function itemInputOf(i: ItemDraft, d: Pick<BasketDraft, 'kind' | 'startMonth' | 'neededBy'>): CreateBucketLineItemInput {
  const due = dateOfDay(i.due);
  return {
    ...ITEM_BASE,
    name: i.name.trim(),
    description: i.notes.trim(),
    amount: amountOf(i.amount),
    categoryId: i.categoryId ?? '',
    categoryType: d.kind === 'income' ? 'Income' : d.kind === 'savings' ? 'Savings' : 'Expense',
    accountId: i.walletId,
    dueDate: due ?? dateOfDay(d.neededBy) ?? null,
    ...(i.often ? { recurrence: recurrenceOf(i.often) } : {}),
    ...(d.kind === 'expense' && i.how ? { behaviour: i.how, spendDays: i.how === 'bit_by_bit' ? (i.spendDays ?? 'any') : null } : {}),
  };
}

/** The items a new basket starts with: those typed, or for income and savings the ones the form implies. */
export function itemInputsOf(d: BasketDraft, savingsCategoryId: string | null): CreateBucketLineItemInput[] {
  if (d.kind === 'expense') return d.items.filter((i) => !itemProblems(i).name && !itemProblems(i).amount).map((i) => itemInputOf(i, d));
  const each = amountOf(d.each);
  if (d.kind === 'income') {
    const start = firstOf(d.startMonth);
    const due = d.often === 'once' ? (dateOfDay(d.neededBy) ?? start) : d.often === 'day' ? start : d.often === 'week' ? nextWeekday(start, d.expectedOn) : dayIn(d.startMonth, d.expectedOn);
    return [
      {
        ...ITEM_BASE,
        name: d.name.trim(),
        amount: each,
        categoryId: d.categoryId ?? '',
        categoryType: 'Income',
        accountId: d.walletId,
        toAccountId: d.walletId,
        dueDate: due,
        incomeMode: d.incomeMode,
      },
    ];
  }
  const saving = (name: string, due: Date): CreateBucketLineItemInput => ({
    ...ITEM_BASE,
    name,
    // By a date: what each month needs to get there (it was saved as 0, so nothing was planned).
    amount: d.growth === 'by_date' ? savingEach(d) : each,
    automation: savingAutomation(d),
    categoryId: savingsCategoryId ?? '',
    categoryType: 'Savings',
    accountId: d.fromId,
    toAccountId: d.toId,
    dueDate: due,
  });
  // Whenever: one item with nothing planned, so saves have somewhere to go and the budget plans nothing.
  if (d.growth === 'whenever') return [{ ...saving('Top-ups', dayIn(d.startMonth, 28)), amount: 0 }];
  if (d.saveOften === 'twice') return [saving('Start of the month', dayIn(d.startMonth, 1)), saving('End of the month', dayIn(d.startMonth, 28))];
  if (d.saveOften === 'week') return [saving('Every week', nextWeekday(firstOf(d.startMonth), 1))];
  return [saving('Each month', dayIn(d.startMonth, 28))];
}

/** Edit basket: the fields of a saved bucket the form shows. */
export function draftOfBucket(
  b: { name: string; type?: string; cadence?: BasketCadence | null; repeats?: 'monthly' | 'once' | null; kind?: 'Fixed' | 'Variable'; amountsKind?: 'fixed' | 'variable' | null; savingsPlan?: SavingsPlan | null; incomeWindow?: { from: number; to: number } | null; deadline: { toDate(): Date } | null; startMonth?: string | null; defaultPaidFrom?: string | null; targetAmount?: number | null; investment?: boolean | null },
  now: Date,
): BasketDraft {
  const kind: BasketKindChoice = b.type === 'Income' ? 'income' : b.type === 'Savings' ? 'savings' : 'expense';
  const cadence = b.cadence ?? ((b.repeats ?? (b.kind === 'Fixed' ? 'monthly' : 'once')) === 'monthly' ? 'Monthly' : 'Once');
  const often = OFTEN_OF[cadence] ?? 'month';
  const deadline = b.deadline?.toDate() ?? null;
  const wallet = b.defaultPaidFrom?.startsWith('account:') ? b.defaultPaidFrom.slice(8) : null;
  return {
    ...emptyBasket(kind, now),
    name: b.name,
    invests: Boolean(b.investment),
    amountsKind: b.amountsKind ?? 'auto',
    windowOn: Boolean(b.incomeWindow),
    windowFrom: b.incomeWindow?.from ?? 24,
    windowTo: b.incomeWindow?.to ?? 5,
    growth: b.savingsPlan?.growth ?? 'schedule',
    saveAuto: Boolean(b.savingsPlan?.auto),
    byDate: b.savingsPlan?.growth === 'by_date' && deadline ? dayKeyOf(deadline) : '',
    floor: b.savingsPlan?.floor ? String(b.savingsPlan.floor) : '',
    startOn: Boolean(b.savingsPlan?.start),
    startWalletId: b.savingsPlan?.start?.walletId ?? null,
    startMode: b.savingsPlan?.start?.mode ?? 'all',
    startValue: b.savingsPlan?.start && b.savingsPlan.start.mode !== 'all' ? String(b.savingsPlan.start.value) : '',
    often,
    neededBy: often === 'once' && deadline ? dayKeyOf(deadline) : '',
    endMonth: often !== 'once' && deadline ? monthKeyOfDate(deadline) : null,
    // Left unset when it never had one: writing it could move dateless items.
    startMonth: b.startMonth ?? '',
    walletId: wallet,
    fromId: wallet,
    target: b.targetAmount ? String(b.targetAmount) : '',
  };
}

/**
 * Edit basket keeps what the form does not show (description, currency,
 * defaults) and changes the rest. How often is written only when it was
 * changed: an older basket with no stored cadence keeps its items' own
 * schedules, and writing one would make its one-off items repeat.
 */
export function editedBucketInput(saved: CreateBucketInput, d: BasketDraft, oftenChanged: boolean): CreateBucketInput {
  const next = bucketInputOf({ ...d, kind: saved.type === 'Income' ? 'income' : saved.type === 'Savings' ? 'savings' : 'expense' }, saved.currency);
  return {
    ...saved,
    name: next.name,
    deadline: next.deadline,
    kind: oftenChanged ? next.kind : saved.kind,
    cadence: oftenChanged && d.kind !== 'savings' ? next.cadence : saved.cadence,
    repeats: oftenChanged ? next.repeats : saved.repeats,
    startMonth: d.startMonth ? next.startMonth : saved.startMonth,
    defaultPaidFrom: next.defaultPaidFrom,
    targetAmount: d.kind === 'savings' ? next.targetAmount : saved.targetAmount,
    ...(d.invests || saved.investment ? { investment: d.kind === 'expense' && d.invests } : {}),
  };
}

/** An item's form from a saved item. */
export function draftOfItem(i: {
  id: string;
  name: string;
  amount: number;
  categoryId?: string | null;
  dueDate: { toDate(): Date } | null;
  accountId: string | null;
  description?: string;
  recurrence?: { frequency: Frequency; interval?: number; rule?: string | null } | null;
  retiredAfter?: string | null;
  behaviour?: Behaviour;
  spendDays?: SpendDays;
  amountNow?: number;
  dueNow?: { toDate(): Date } | null;
}): ItemDraft {
  const due = i.dueNow ?? i.dueDate;
  return {
    ...emptyItem(),
    id: i.id,
    name: i.name,
    amount: String(i.amountNow ?? i.amount),
    categoryId: i.categoryId || null,
    due: due ? dayKeyOf(due.toDate()) : '',
    walletId: i.accountId,
    notes: i.description ?? '',
    often: oftenOf(i.recurrence),
    until: i.retiredAfter ?? '',
    ...(i.behaviour ? { how: i.behaviour, spendDays: i.spendDays ?? null } : {}),
  };
}

type SavedItemExtras = {
  priority?: CreateBucketLineItemInput['priority'];
  necessity?: CreateBucketLineItemInput['necessity'];
  toAccountId?: string | null;
  charges?: number | null;
  recurrence?: { frequency: Frequency; interval: number; rule?: string | null } | null;
  subItems?: CreateBucketLineItemInput['subItems'] | null;
};

/** What Dreda's item update would otherwise overwrite: kept as saved, since the form does not show it. */
export function keptOfItem(saved: SavedItemExtras): Partial<CreateBucketLineItemInput> {
  return {
    ...(saved.priority ? { priority: saved.priority } : {}),
    ...(saved.necessity ? { necessity: saved.necessity } : {}),
    toAccountId: saved.toAccountId ?? null,
    charges: saved.charges ?? null,
    recurrence: saved.recurrence ? { frequency: saved.recurrence.frequency, interval: saved.recurrence.interval ?? 1, rule: saved.recurrence.rule ?? null } : null,
    subItems: saved.subItems ?? [],
  };
}

/** Fixed or variable (James, 24 December 2026): Dredda works it out unless people say. */
export const AMOUNTS_KIND_CHOICES: { value: BasketDraft['amountsKind']; label: string }[] = [
  { value: 'auto', label: 'Let Dredda decide' },
  { value: 'fixed', label: 'Fixed' },
  { value: 'variable', label: 'Variable' },
];

/** The savings plan a savings draft describes (Dredda's own field on the basket). */
/** By a date: the monthly amount from the start month to the date, rounded up. */
export function savingEach(d: Pick<BasketDraft, 'target' | 'byDate' | 'startMonth'>, saved = 0, from?: string): number {
  const by = dateOfDay(d.byDate);
  const month = from && from > d.startMonth ? from : d.startMonth;
  const n = month ? monthlyToReach(amountOf(d.target), saved, by, month) : null;
  return n ? Math.ceil(n) : 0;
}

/** Taken automatically: prepared on its day for one tap; by hand: a reminder. */
export const savingAutomation = (d: Pick<BasketDraft, 'saveAuto'>) => (d.saveAuto ? { mode: 'prepare' as const, trigger: 'due' as const } : { mode: 'remind' as const });

export function savingsPlanOf(d: BasketDraft): SavingsPlan {
  return {
    start: d.startOn && d.startWalletId ? { walletId: d.startWalletId, mode: d.startMode, value: d.startMode === 'all' ? 0 : amountOf(d.startValue) } : null,
    growth: d.growth,
    floor: d.growth === 'whenever' && amountOf(d.floor) > 0 ? amountOf(d.floor) : null,
    ...(d.saveAuto ? { auto: true } : {}),
  };
}

export const GROWTH_CHOICES: { value: BasketDraft['growth']; label: string }[] = [
  { value: 'schedule', label: 'Regularly' },
  { value: 'by_date', label: 'By a date' },
  { value: 'whenever', label: 'Whenever I can' },
];

export const START_MODE_CHOICES: { value: BasketDraft['startMode']; label: string }[] = [
  { value: 'all', label: 'All of it' },
  { value: 'amount', label: 'An amount' },
  { value: 'percent', label: 'A share' },
];

/** Income: the days it arrives between, or null for a set day. */
export const incomeWindowOf = (d: BasketDraft): { from: number; to: number } | null => (d.kind === 'income' && d.windowOn ? { from: d.windowFrom, to: d.windowTo } : null);

/** "From the 24th to the 5th: when it comes before the 1st, it is next month's." */
export function windowWords(from: number, to: number): string {
  const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
  return from > to
    ? `It arrives between the ${ord(from)} and the ${ord(to)}. When it comes before the 1st, it counts as income for the next month, and you can spend from it straight away.`
    : `It arrives between the ${ord(from)} and the ${ord(to)} of the month it is for.`;
}
