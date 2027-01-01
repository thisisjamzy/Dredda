// New entry (design page Forms, section 0, "New entry, on one page"): the
// form's state and rules, pure so they can be tested. The writes are in
// api/entryWrites.ts and follow Dreda's logic/addTransaction handleConfirm.

import { suggestFunding, type SuggestLine } from '@/src/core/viewmodels/plans/suggestFunding';
import { HOW_OFTEN, loanName, type DebtSide } from './debts';
import { amount as group, fcfa } from './format';
import type { PlanInterval } from '@/src/core/viewmodels/debt';

export type EntryType = 'expense' | 'income' | 'savings' | 'transfer' | 'debt';

export const ENTRY_TYPES: { value: EntryType; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'savings', label: 'Savings' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'debt', label: 'Debt' },
];

/** What the banner calls it. */
export const ENTRY_TITLE: Record<EntryType, string> = {
  expense: 'Expense',
  income: 'Income',
  savings: 'Savings',
  transfer: 'Transfer',
  debt: 'Debt repayment',
};

export const SAVE_LABEL: Record<EntryType, string> = {
  expense: 'Save expense',
  income: 'Save income',
  savings: 'Save to savings',
  transfer: 'Save transfer',
  debt: 'Save repayment',
};

/** What a saved entry is called in "Expense saved". */
export const SAVED_TITLE: Record<EntryType, string> = {
  expense: 'Expense saved',
  income: 'Income saved',
  savings: 'Savings saved',
  transfer: 'Transfer saved',
  debt: 'Repayment saved',
};

/** The basket item type each entry type pays. */
const ITEM_TYPE: Partial<Record<EntryType, 'Expense' | 'Income' | 'Savings'>> = { expense: 'Expense', income: 'Income' };

/**
 * Money a balance check found missing (or extra) in a wallet, which an entry
 * can explain. It is offered beside the wallets, by wallet: the wallet keeps
 * the balance that was counted, and what is unexplained goes down.
 */
export interface EntryGap {
  /** unexplained:{wallet} */
  id: string;
  walletId: string;
  name: string;
  /** Below 0 is missing, above 0 is extra. */
  amount: number;
}
const GAP = 'unexplained:';
export const gapId = (walletId: string) => `${GAP}${walletId}`;
/** The wallet an unexplained choice stands for, or null for an ordinary wallet. */
export const gapWallet = (id: string | null | undefined): string | null => (id?.startsWith(GAP) ? id.slice(GAP.length) : null);
export const gapOfWallet = (look: Pick<EntryLookups, 'unexplained'>, id: string | null): EntryGap | null => (look.unexplained ?? []).find((g) => g.id === id) ?? null;

/** A wallet's name, unexplained money included. */
export const entryWalletName = (look: EntryLookups, id: string | null): string | null =>
  gapWallet(id) ? (gapOfWallet(look, id)?.name ?? 'Unexplained money') : id ? (look.wallets.find((w) => w.id === id)?.name ?? null) : null;

export type UnplannedWhy = 'emergency' | 'necessary' | 'could_have_waited';
/** "What kind was it?" on spending that was not planned. */
export const UNPLANNED_WHY: { value: UnplannedWhy; label: string; note: string }[] = [
  { value: 'emergency', label: 'An emergency', note: 'It could not wait and could not be foreseen' },
  { value: 'necessary', label: 'Necessary', note: 'Needed, and worth planning next time' },
  { value: 'could_have_waited', label: 'Could have waited', note: 'A choice, not a need' },
];

export interface EntryWallet {
  id: string;
  name: string;
  balance: number;
  /** Blocked or a Savings Account: counts as savings. */
  savings: boolean;
  /** Dreda's frozen: no entries in or out until it is unfrozen. */
  frozen: boolean;
  /** Money blocked inside it, which bills cannot use. For the preview. */
  locked?: number;
  /** Its one currency (Import data asks for both amounts when two differ). */
  currency?: string;
  /** A Mobile Money wallet: it usually charges. */
  charges?: boolean;
}

export interface EntryItem {
  /** itemId@month */
  key: string;
  itemId: string;
  bucketId: string;
  bucketName: string;
  name: string;
  type: 'Expense' | 'Income' | 'Savings' | 'Transfer';
  categoryId: string | null;
  categoryName: string;
  /** What is still to pay (or to come in) this month. */
  left: number;
  accountId: string | null;
  /** Planned for the month, and the next date it is due: a bill has one. For the preview. */
  planned?: number;
  due?: Date | null;
  /** In an investment basket: an expense on it is also money put into an investment. */
  invests?: boolean;
}

export interface EntryCategory {
  id: string;
  name: string;
  type: 'Expense' | 'Income' | 'Savings';
}

export interface EntryGoal {
  id: string;
  name: string;
}

export interface EntryDebt {
  id: string;
  name: string;
  lender: string;
  balance: number;
  side: DebtSide;
  /** Its repayments planned and not paid yet, soonest first (null amount: everything left). */
  planned?: { id: string; date: Date; amount: number | null }[];
}

/** An open investment an income can be a return from. */
export interface EntryInvestment {
  id: string;
  name: string;
  /** The expected return that money on a day (yyyy-MM-dd) answers. */
  dueOn: (day: string) => { key: string; date: Date; amount: number } | null;
  walletId: string | null;
}

export interface EntryLookups {
  wallets: EntryWallet[];
  /** What balance checks found and nothing has explained, by wallet. */
  unexplained?: EntryGap[];
  items: EntryItem[];
  categories: EntryCategory[];
  goals: EntryGoal[];
  debts: EntryDebt[];
  investments?: EntryInvestment[];
  /** What came in this month, for "Paid from income" on spending in no basket. */
  incomes?: SuggestLine[];
  /** Unplanned spending each income already paid for this month. */
  incomeSpent?: Record<string, number>;
  /** The month's unplanned spending so far, and the part that was an emergency. For the preview. */
  unplanned?: { total: number; emergency: number };
  /** Income baskets that arrive in a window across the month's end (salary from the 24th to the 5th), by basket id. */
  incomeWindows?: Record<string, IncomeWindow>;
}

/** When income arrives: from one day of the month to another. A window that
 *  crosses the month's end (24th to 5th) is income for the month after the
 *  one it arrives in when it comes early (James, 24 December 2026). */
export interface IncomeWindow {
  from: number;
  to: number;
}

export interface EntryDraft {
  type: EntryType;
  /** Digits as typed, at most one decimal point. */
  amount: string;
  note: string;
  /** Expense and income: the basket item it pays, or "not planned" with a category. */
  bucketId: string | null;
  itemId: string | null;
  notPlanned: boolean;
  /** A not planned expense that was an emergency (build brief B2). */
  emergency: boolean;
  /** What kind of unplanned spending it was. Left out or null: not said. */
  why?: UnplannedWhy | null;
  categoryId: string | null;
  fromId: string | null;
  toId: string | null;
  /** A not planned expense: the income it was paid from, or null for none. Left out, the likeliest one. */
  incomeId?: string | null;
  /** What was taken on top, as typed: a transfer's cost, or a Mobile Money charge. */
  charge: string;
  goalId: string | null;
  debtId: string | null;
  /** Debt repayments: the planned repayment it pays ('' for none planned, undefined for the soonest). */
  repaymentFor?: string;
  /** Income that is a loan, or money lent from an expense: saving also adds the debt. */
  borrowed: boolean;
  /** Income: a return from this investment, against the expected day (yyyy-MM-dd) or none. */
  investmentId: string | null;
  investmentDue: string | null;
  lender: string;
  /** yyyy-MM-dd, or '' for no date. */
  repayBy: string;
  /** Its payment plan; no amount means none. */
  planEach: string;
  planOften: PlanInterval;
  /** yyyy-MM-dd */
  day: string;
  /** Minutes after midnight, or null for "the time it is saved". */
  time: number | null;
  /** The month it counts for (yyyy-MM), when not the month of its date: salary paid on 24 December for January. */
  forMonth?: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthOfDay = (day: string) => day.slice(0, 7);
const dateOfDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function emptyEntry(now: Date, type: EntryType = 'expense'): EntryDraft {
  return { type, amount: '', note: '', bucketId: null, itemId: null, notPlanned: false, emergency: false, why: null, categoryId: null, fromId: null, toId: null, charge: '', goalId: null, debtId: null, borrowed: false, investmentId: null, investmentDue: null, lender: '', repayBy: '', planEach: '', planOften: 'monthly', day: dayOf(now), time: null };
}

// ---- The amount ----

const MAX_DIGITS = 12;
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'back';

/** The number pad: no leading zeros, at most 12 digits. */
export function pressKey(amount: string, key: PadKey): string {
  if (key === 'back') return amount.slice(0, -1);
  const next = amount === '0' || amount === '' ? key.replace(/^0+/, '') : amount + key;
  return next.replace(/\D/g, '').length > MAX_DIGITS ? amount : next;
}

/** What was typed on a keyboard: digits and one decimal point, two places. */
export function typedAmount(text: string): string {
  const clean = text.replace(/[^\d.]/g, '');
  const [whole, ...rest] = clean.split('.');
  const digits = whole.replace(/^0+(?=\d)/, '').slice(0, MAX_DIGITS);
  return rest.length ? `${digits || '0'}.${rest.join('').slice(0, 2)}` : digits;
}

export const amountOfEntry = (text: string) => {
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

// ---- Choices ----

/** The baskets with items an entry of this type can pay, in the order they come. */
export function basketsFor(type: EntryType, items: EntryItem[]): { id: string; name: string; left: number; count: number }[] {
  const want = ITEM_TYPE[type];
  if (!want) return [];
  const out = new Map<string, { id: string; name: string; left: number; count: number }>();
  for (const i of items) {
    if (i.type !== want) continue;
    const b = out.get(i.bucketId) ?? { id: i.bucketId, name: i.bucketName, left: 0, count: 0 };
    b.left += Math.max(0, i.left);
    b.count += 1;
    out.set(i.bucketId, b);
  }
  return [...out.values()];
}

export function itemsIn(type: EntryType, bucketId: string | null, items: EntryItem[]): EntryItem[] {
  const want = ITEM_TYPE[type];
  return bucketId && want ? items.filter((i) => i.bucketId === bucketId && i.type === want) : [];
}

export const itemOf = (d: EntryDraft, items: EntryItem[]) => (d.itemId ? items.find((i) => i.itemId === d.itemId && i.bucketId === d.bucketId) ?? null : null);

/** Changing the type keeps the amount, note, date and time, and the wallet it uses. */
export function withType(d: EntryDraft, type: EntryType): EntryDraft {
  if (type === d.type) return d;
  const wallet = d.type === 'income' ? d.toId : d.fromId;
  const next: EntryDraft = { ...emptyEntry(new Date(), type), amount: d.amount, note: d.note, day: d.day, time: d.time };
  return type === 'income' ? { ...next, toId: wallet } : { ...next, fromId: wallet };
}

export function withBasket(d: EntryDraft, bucketId: string | null): EntryDraft {
  d = { ...d, investmentId: null, investmentDue: null };
  if (bucketId === null) return { ...d, bucketId: null, itemId: null, notPlanned: true, categoryId: d.notPlanned ? d.categoryId : null };
  return { ...d, bucketId, itemId: d.bucketId === bucketId ? d.itemId : null, notPlanned: false, emergency: false, why: null, categoryId: d.bucketId === bucketId ? d.categoryId : null };
}

/** "Was it planned?" or "Did you expect it?": Planned (Expected) asks for the
 *  basket and item; Not planned (Unexpected) for what it was and a category. */
export function withPlanned(d: EntryDraft, planned: boolean): EntryDraft {
  if (planned === !d.notPlanned) return d;
  return planned ? { ...d, notPlanned: false, emergency: false, why: null, categoryId: null, bucketId: null, itemId: null } : withBasket(d, null);
}

/** Choosing an item sets its category, and its wallet when none is chosen yet. */
export function withItem(d: EntryDraft, item: EntryItem): EntryDraft {
  const walletKey = d.type === 'income' ? 'toId' : 'fromId';
  return { ...d, bucketId: item.bucketId, itemId: item.itemId, notPlanned: false, emergency: false, why: null, categoryId: item.categoryId, [walletKey]: d[walletKey] ?? item.accountId, amount: d.amount || (item.left > 0 ? String(Math.round(item.left)) : '') };
}

/** A return from an investment: its own category, and the amount expected when none is typed. */
export function withInvestment(d: EntryDraft, inv: EntryInvestment, day = d.day): EntryDraft {
  const due = inv.dueOn(day);
  return { ...d, bucketId: null, itemId: null, notPlanned: false, borrowed: false, categoryId: null, investmentId: inv.id, investmentDue: due?.key ?? null, toId: d.toId ?? inv.walletId, amount: d.amount || (due ? String(Math.round(due.amount)) : '') };
}

/** Another date: a return answers the one due on the new day, unless another was chosen (or a link named one). */
export function withDay(d: EntryDraft, day: string, inv: EntryInvestment | null): EntryDraft {
  const was = inv?.dueOn(d.day) ?? null;
  if (!inv || d.investmentDue !== (was?.key ?? null)) return { ...d, day };
  const due = inv.dueOn(day);
  const untouched = was !== null && d.amount === String(Math.round(was.amount));
  return { ...d, day, investmentDue: due?.key ?? null, amount: due && (untouched || !d.amount) ? String(Math.round(due.amount)) : d.amount };
}

/** The income a not planned expense is paid from: the one chosen, or the likeliest from its wallet. */
export function paidFromIncome(d: EntryDraft, look: EntryLookups): { id: string | null; suggested: boolean } {
  if (d.type !== 'expense' || !d.notPlanned) return { id: null, suggested: false };
  if (d.incomeId !== undefined) return { id: d.incomeId, suggested: false };
  const id = suggestFunding(d.fromId, dateOfDay(d.day), look.incomes ?? [], look.incomeSpent)?.lineId ?? null;
  return { id, suggested: id !== null };
}

export const investmentOf = (d: EntryDraft, look: EntryLookups) => (d.type === 'income' && d.investmentId ? (look.investments?.find((i) => i.id === d.investmentId) ?? null) : null);

// ---- Reading it back ----

export const debtOf = (d: EntryDraft, look: EntryLookups) => (d.type === 'debt' ? (look.debts.find((x) => x.id === d.debtId) ?? null) : null);

/** Money coming in: income, or a debt owed to you being paid back. */
export const comesIn = (d: EntryDraft, look: EntryLookups) => d.type === 'income' || debtOf(d, look)?.side === 'owed';

/** Money given to someone who gives it back: not spending, so nothing asks whether it was planned. */
export const isLending = (d: Pick<EntryDraft, 'type' | 'borrowed'>) => d.type === 'expense' && d.borrowed;

export const saveLabel = (d: Pick<EntryDraft, 'type' | 'borrowed'>) => (isLending(d) ? 'Save loan' : SAVE_LABEL[d.type]);

/** What saving borrowed money also does: "Saving also creates the debt Loan from Emmanuel, with 150 000 to pay back." */
export function borrowedWords(d: EntryDraft): string {
  const n = amountOfEntry(d.amount);
  const each = amountOfEntry(d.planEach);
  const plan = each > 0 ? ` ${group(each)} ${HOW_OFTEN.find((o) => o.value === d.planOften)!.label.toLowerCase()}.` : '';
  if (isLending(d)) return `It is not counted as spending. Saving also adds ${loanName('', d.lender, 'owed')} to Debts${n > 0 ? `, with ${group(n)} owed to you` : ''}.${plan}`;
  return `Saving also creates the debt ${loanName('', d.lender)}${n > 0 ? `, with ${group(n)} to pay back` : ''}.${plan}`;
}

const nameIn = <T extends { id: string; name: string }>(list: T[], id: string | null) => (id ? list.find((x) => x.id === id)?.name ?? null : null);

/** The banner's second line, such as "Electricity, in Monthly bills". */
export function summaryOf(d: EntryDraft, look: EntryLookups): string {
  const wallet = (id: string | null) => entryWalletName(look, id);
  if (d.type === 'expense' || d.type === 'income') {
    const item = itemOf(d, look.items);
    if (isLending(d)) return `${loanName('', d.lender, 'owed')}, coming back`;
    if (d.type === 'income' && d.borrowed) return `${loanName('', d.lender)}, to pay back`;
    const inv = investmentOf(d, look);
    if (inv) return `Return from ${inv.name}`;
    if (item) return `${item.name}, in ${item.bucketName}`;
    if (d.notPlanned) return `${d.type === 'income' ? 'Unexpected' : UNPLANNED_WHY.find((w) => w.value === d.why) ? `Not planned, ${UNPLANNED_WHY.find((w) => w.value === d.why)!.label.toLowerCase()}` : d.emergency ? 'Not planned, an emergency' : 'Not planned'}, ${nameIn(look.categories, d.categoryId) ?? 'no category yet'}`;
    return 'Choose what it is for';
  }
  if (d.type === 'savings') {
    const goal = nameIn(look.goals, d.goalId);
    if (goal) return `${goal}, a savings basket`;
    return wallet(d.toId) ? `Into ${wallet(d.toId)}` : 'Choose where it goes';
  }
  if (d.type === 'transfer') return wallet(d.fromId) && wallet(d.toId) ? `${wallet(d.fromId)} to ${wallet(d.toId)}` : 'Choose the wallets';
  const debt = debtOf(d, look);
  return debt ? `${debt.name}${debt.lender ? `, ${debt.side === 'owed' ? 'from' : 'to'} ${debt.lender}` : ''}` : 'Choose the debt';
}

/** "Today, 09:12", "Yesterday, 18:40" or "Mon 14 Dec, 12:05"; no time set reads the clock now. */
export function whenLabel(day: string, time: number | null, now: Date): string {
  const minutes = time ?? now.getHours() * 60 + now.getMinutes();
  const clock = `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  const date = dateOfDay(day);
  const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - date.getTime()) / 86400000);
  const name =
    diff === 0
      ? 'Today'
      : diff === 1
        ? 'Yesterday'
        : diff === -1
          ? 'Tomorrow'
          : `${date.toLocaleString('en-GB', { weekday: 'short' })} ${date.getDate()} ${date.toLocaleString('en-GB', { month: 'short' })}${date.getFullYear() !== now.getFullYear() ? ` ${date.getFullYear()}` : ''}`;
  return `${name}, ${clock}`;
}

/** "09:12" (or "0912", "912") to 552; anything else null. */
export function minutesOf(text: string): number | null {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** The first thing stopping it being saved, in plain words, or null. */
export function entryProblem(d: EntryDraft, look: EntryLookups): string | null {
  const amount = amountOfEntry(d.amount);
  if (amount <= 0) return 'Type the amount.';
  const wallet = (id: string | null) => look.wallets.find((w) => w.id === id);
  const borrowed = d.borrowed && (d.type === 'income' || d.type === 'expense');
  if (borrowed && !d.lender.trim()) return isLending(d) ? 'Say who you lent it to.' : 'Say who lent it to you.';
  if (borrowed && d.repayBy && d.repayBy < d.day) return isLending(d) ? '"Back by" is before the date you lent it.' : '"Repay by" is before the date it came in.';
  if (isLending(d) && gapWallet(d.fromId)) return 'Choose the wallet it came from.';
  if ((d.type === 'expense' || d.type === 'income') && !borrowed && !investmentOf(d, look)) {
    if (!d.itemId && !d.notPlanned) return d.type === 'expense' ? 'Choose the basket it is paid from, or Not planned.' : 'Choose what it is for, or Unexpected.';
    if (d.notPlanned && !d.categoryId) return 'Choose a category.';
  }
  if (d.type === 'debt' && !d.debtId) return 'Choose the debt.';
  if (d.type === 'savings' && !d.toId) return 'Choose the wallet it goes into.';
  if (d.type === 'transfer' && !d.toId) return 'Choose the wallet it goes to.';
  const fromKey = d.type === 'income' ? 'toId' : 'fromId';
  if (!d[fromKey]) return comesIn(d, look) ? 'Choose the wallet it went into.' : 'Choose the wallet it is paid from.';
  if ((d.type === 'transfer' || d.type === 'savings') && d.fromId === d.toId) return 'Choose two different wallets.';
  if (!comesIn(d, look)) {
    const from = wallet(d.fromId);
    const charge = chargeOf(d, look);
    if (from && amount + charge > from.balance + 0.5) return `${from.name} has only ${fcfa(from.balance)}.`;
    if (gapWallet(d.fromId) && d.type !== 'expense') return 'Unexplained money can only be explained by spending or income.';
  }
  const gap = gapOfWallet(look, d[fromKey]);
  if (gap && amount + chargeOf(d, look) > Math.abs(gap.amount) + 0.5) return `Only ${fcfa(Math.abs(gap.amount))} is ${gap.amount < 0 ? 'missing' : 'extra'} there. Record the rest from the wallet itself.`;
  return null;
}

/** What is taken on top of the amount: on money going out, never on money coming in. */
export const canCharge = (d: EntryDraft, look: Pick<EntryLookups, 'debts'>): boolean => d.type === 'transfer' || d.type === 'expense' || (d.type === 'debt' && look.debts.find((x) => x.id === d.debtId)?.side !== 'owed');
export const chargeOf = (d: EntryDraft, look: Pick<EntryLookups, 'debts'>): number => (canCharge(d, look) ? amountOfEntry(d.charge) : 0);

/** The figure "MTN Mobile Money now has 33 000 FCFA" uses after saving. */
export function balanceAfter(d: EntryDraft, look: EntryLookups): { walletId: string; balance: number } | null {
  const amount = amountOfEntry(d.amount);
  const id = d.type === 'income' ? d.toId : d.fromId;
  const w = look.wallets.find((x) => x.id === id);
  if (!w) return null;
  const charge = chargeOf(d, look);
  return { walletId: w.id, balance: comesIn(d, look) ? w.balance + amount : w.balance - amount - charge };
}

/** A link such as /new?type=transfer&from=everyday&to=mtn&amount=26000, or ?wallet=mtn. */
export function entryFromLink(params: { get: (k: string) => string | null }, now: Date): EntryDraft {
  const type = ENTRY_TYPES.find((t) => t.value === params.get('type'))?.value ?? 'expense';
  const d = emptyEntry(now, type);
  const wallet = params.get('wallet');
  const amount = typedAmount(params.get('amount') ?? '');
  return {
    ...d,
    amount,
    fromId: params.get('from') ?? (type !== 'income' ? wallet : null),
    debtId: type === 'debt' ? params.get('debt') : null,
    toId: params.get('to') ?? (type === 'income' ? wallet : null),
    // A basket item's Pay button: the item is filled in once the choices load (fillLinkedItem).
    bucketId: params.get('basket') ?? d.bucketId,
    itemId: params.get('item') ?? d.itemId,
    // A return from an investment: the rest is filled in once its choices load (fillLinkedInvestment).
    investmentId: type === 'income' ? params.get('investment') : null,
    investmentDue: type === 'income' && params.get('investment') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('due') ?? '') ? params.get('due') : null,
  };
}

/** A draft from a basket item's link, once its item is known: the item's category and wallet, the link's amount. */
export function fillLinkedItem(d: EntryDraft, items: EntryItem[]): EntryDraft | null {
  if (!d.itemId || d.categoryId) return null;
  const item = items.find((i) => i.itemId === d.itemId && (!d.bucketId || i.bucketId === d.bucketId));
  if (!item) return null;
  return withItem(d, item);
}

/** A draft from an investment's link, once it is known. */
export function fillLinkedInvestment(d: EntryDraft, look: EntryLookups): EntryDraft | null {
  if (!d.investmentId || d.toId) return null;
  const inv = look.investments?.find((i) => i.id === d.investmentId);
  // The link names the return it is for (an overdue one, say); without one it goes by the date.
  return inv ? withInvestment({ ...d, investmentId: null }, inv, d.investmentDue ?? d.day) : null;
}

// ---- Editing a saved entry ----

/** A saved entry as the edit form reads it (a transaction or a transfer doc, dates as Dates). */
export interface StoredEntry {
  id: string;
  record: 'transaction' | 'transfer';
  date: Date;
  occurredAt?: Date | null;
  loggedAt?: Date | null;
  createdAt?: Date | null;
  timeSource?: 'user' | 'recorded' | null;
  amount: number;
  description?: string;
  /** Dredda's own: a not planned expense that was an emergency. */
  emergency?: boolean;
  unplannedWhy?: UnplannedWhy | null;
  /** The unexplained money it explains. */
  explains?: boolean;
  // A transaction
  type?: string;
  direction?: 'Inflow' | 'Outflow';
  accountId?: string;
  categoryId?: string | null;
  bucketItem?: { bucketId: string; itemId: string } | null;
  /** The income it was paid from. */
  fundingLineId?: string | null;
  isDebtRepayment?: boolean;
  linkedDebtId?: string | null;
  incomeSubtype?: string | null;
  investment?: { id: string } | null;
  isUnjustifiedAdjustment?: boolean;
  // A transfer
  fromAccountId?: string;
  toAccountId?: string;
  charges?: number;
  kind?: string;
  goalId?: string | null;
  debtId?: string | null;
}

/** Why an entry is changed somewhere else, and where; null when this form can edit it. */
export function editElsewhere(s: StoredEntry): { why: string; href: string; label: string } | null {
  const debtId = s.linkedDebtId ?? s.debtId ?? null;
  if (s.isDebtRepayment || s.incomeSubtype === 'debt_financing' || debtId)
    return { why: 'This entry belongs to a debt, so it is changed from the debt, where its balance is kept right.', href: debtId ? `/debts/${encodeURIComponent(debtId)}` : '/debts', label: 'Open the debt' };
  if (s.investment)
    return {
      why: 'This entry belongs to an investment, so it is changed from the investment.',
      // Straight to its day there, where it can be edited (James, 27 December 2026).
      href: `/investments/${encodeURIComponent(s.investment.id)}?day=${dayOf(s.date)}&side=${s.direction === 'Outflow' ? 'put' : 'return'}`,
      label: 'Edit it in the investment',
    };
  if (s.isUnjustifiedAdjustment) return { why: 'This entry came from a balance check, so it is undone from the check.', href: '/settings/balance-check', label: 'Open balance checks' };
  return null;
}

/** The kinds an edit can switch between: a transaction stays a transaction, a transfer a transfer. */
export const editableTypes = (record: StoredEntry['record']): EntryType[] => (record === 'transfer' ? ['transfer', 'savings'] : ['expense', 'income']);

/** The form filled from a saved entry. `time` is its clock time when the user had set one. */
export function draftOfStored(s: StoredEntry, time: number | null): EntryDraft {
  const base = { ...emptyEntry(s.date), amount: String(s.amount), note: s.description ?? '', day: dayOf(s.date), time };
  if (s.record === 'transfer') {
    return { ...base, type: s.kind === 'Wallet to savings' ? 'savings' : 'transfer', fromId: s.fromAccountId ?? null, toId: s.toAccountId ?? null, charge: s.charges ? String(s.charges) : '', goalId: s.goalId ?? null };
  }
  const income = s.direction === 'Inflow';
  const link = s.bucketItem ?? null;
  return {
    ...base,
    type: income ? 'income' : 'expense',
    fromId: income ? null : (s.accountId ?? null),
    toId: income ? (s.accountId ?? null) : null,
    categoryId: s.categoryId ?? null,
    bucketId: link?.bucketId ?? null,
    itemId: link?.itemId ?? null,
    notPlanned: !link,
    incomeId: s.fundingLineId ?? null,
    emergency: !income && !link && Boolean(s.emergency),
    why: !income && !link ? (s.unplannedWhy ?? (s.emergency ? 'emergency' : null)) : null,
    charge: s.charges ? String(s.charges) : '',
  };
}

// ---- The month an entry counts for (James, 24 December 2026) ----

const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

/** The month an entry counts for in the budget: the one chosen, or its date's. */
export const countsFor = (d: Pick<EntryDraft, 'day' | 'forMonth'>) => d.forMonth || monthOfDay(d.day);

/** Near a month's end or start, income and spending can count for the month beside it: the two to choose from. */
export function countsForChoices(day: string): [string, string] | null {
  const date = Number(day.slice(8, 10));
  const month = monthOfDay(day);
  if (date >= 15) return [month, shiftMonth(month, 1)];
  if (date <= 10) return [shiftMonth(month, -1), month];
  return null;
}

/** Income from a basket that arrives across the month's end counts for the next month when it comes early. */
export function defaultForMonth(d: EntryDraft, look: Pick<EntryLookups, 'incomeWindows'>): string | null {
  if (d.type !== 'income' || !d.bucketId) return null;
  const w = look.incomeWindows?.[d.bucketId];
  if (!w || w.from <= w.to) return null;
  return Number(d.day.slice(8, 10)) >= w.from ? shiftMonth(monthOfDay(d.day), 1) : null;
}
