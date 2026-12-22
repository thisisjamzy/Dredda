// Planning what an income pays for (design page Income, "Plan this income"):
// amounts typed against savings and basket items become each item's links.
// An expense is paid once, so what this income takes of it, the others stop
// paying; savings can grow, so this income's part is added on top. Pure;
// tested in test/moneyIncomePlanning.test.ts.

import type { FundingShare } from '@/src/core/shared/budget/funding';
import type { FundingEntry } from '@/src/core/shared/firestore/types';
import type { ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { amount, shortDay } from './format';

const r2 = (n: number) => Math.round(n * 100) / 100;

export type PlanItem = Pick<ItemMonth, 'itemId' | 'bucketId' | 'bucketName' | 'name' | 'type' | 'planned' | 'funding' | 'recurring' | 'dueDates' | 'due' | 'occurrences' | 'actual'>;

export interface PlanChange {
  item: PlanItem;
  /** The item's links after the change, in the display currency. */
  entries: FundingEntry[];
  /** Its new plan for the month, when this income adds to it. */
  raiseTo: number | null;
}

const others = (item: PlanItem, lineId: string): FundingShare[] => item.funding.filter((f) => f.lineId !== lineId && f.amount > 0.004);
const sum = (list: { amount: number }[]) => r2(list.reduce((s, x) => s + x.amount, 0));
export const shareOf = (item: PlanItem, lineId: string) => item.funding.find((f) => f.lineId === lineId)?.amount ?? 0;

/** Shares as they are saved: one income paying for all of it follows the item when its amount changes. */
export function storedShares(shares: FundingShare[], planned: number): FundingEntry[] {
  const paid = shares.filter((s) => s.amount > 0.004);
  return paid.map((s) => ({ lineId: s.lineId, amount: paid.length === 1 && s.amount >= planned - 0.004 ? null : s.amount }));
}

/** One item paid `n` from the income. Zero takes the income off it. */
export function changeFor(item: PlanItem, lineId: string, n: number): PlanChange {
  const rest = others(item, lineId);
  const value = r2(Math.max(0, n));
  if (value <= 0.004) return { item, entries: storedShares(rest, item.planned), raiseTo: null };
  const shared = sum(rest);
  const total = item.type === 'Savings' ? Math.max(item.planned, r2(shared + value)) : Math.max(item.planned, value);
  // The others give way, the last one first.
  let room = r2(total - value);
  const kept: FundingEntry[] = [];
  for (const f of rest) {
    const take = Math.min(f.amount, Math.max(0, room));
    room = r2(room - take);
    if (take > 0.004) kept.push({ lineId: f.lineId, amount: r2(take) });
  }
  // All of it, from this income alone: stored as "the whole plan", so it follows the item when its amount changes.
  const whole = !kept.length && value >= total - 0.004;
  return { item, entries: [...kept, { lineId, amount: whole ? null : value }], raiseTo: total > item.planned + 0.004 ? total : null };
}

/** Every item whose part of this income changed. `typed` is by item id. */
export function planChanges(items: PlanItem[], lineId: string, typed: ReadonlyMap<string, number>): PlanChange[] {
  return items.flatMap((item) => {
    const was = shareOf(item, lineId);
    const now = typed.get(item.itemId);
    if (now === undefined || Math.abs(now - was) <= 0.004) return [];
    return [changeFor(item, lineId, now)];
  });
}

/** The same changes for an income whose id is only known once it is saved. */
export const forLine = (changes: PlanChange[], from: string, to: string): PlanChange[] => changes.map((c) => ({ ...c, entries: c.entries.map((e) => (e.lineId === from ? { ...e, lineId: to } : e)) }));

/** What an amount means for the item, under its name in the form. */
export function planLine(item: PlanItem, lineId: string, n: number, lineName: (id: string) => string): string | null {
  const c = changeFor(item, lineId, n);
  if (c.raiseTo !== null) return `${item.name} goes up to ${amount(c.raiseTo)}`;
  const cut = others(item, lineId).find((f) => (c.entries.find((e) => e.lineId === f.lineId)?.amount ?? 0) < f.amount - 0.004);
  if (cut) {
    const left = c.entries.find((e) => e.lineId === cut.lineId)?.amount ?? 0;
    return left > 0.5 ? `${lineName(cut.lineId)} then pays ${amount(left)} of it` : `${lineName(cut.lineId)} no longer pays for it`;
  }
  const paid = sum(c.entries.map((e) => ({ amount: e.amount ?? item.planned })));
  const short = r2(item.planned - paid);
  return short > 0.5 && n > 0.5 ? `${amount(short)} of it still has no income` : null;
}

/** The amount a newly picked item starts with: what nothing pays for yet, as far as the income goes. */
export function firstShare(item: PlanItem, lineId: string, left: number): number {
  const open = r2(Math.max(0, item.planned - sum(others(item, lineId))));
  return r2(Math.max(0, Math.min(Math.max(0, left), open > 0.5 ? open : item.type === 'Savings' ? Math.max(0, left) : item.planned)));
}

const REPAYMENTS_BASKET = 'debt-repayments';

/** What the income can be given to: savings, or items to pay for, soonest first. */
export function planChoices<T extends PlanItem & Pick<ItemMonth, 'archived' | 'closed'>>(items: T[], kind: 'savings' | 'item', chosen: ReadonlySet<string>): T[] {
  const day = (i: PlanItem) => (i.dueDates[0] ?? i.due)?.getTime() ?? Infinity;
  return items
    .filter((i) => !i.archived && !i.closed && !chosen.has(i.itemId) && i.type === (kind === 'savings' ? 'Savings' : 'Expense') && (i.planned > 0.5 || kind === 'savings'))
    .sort((a, b) => Number(a.bucketId === REPAYMENTS_BASKET) - Number(b.bucketId === REPAYMENTS_BASKET) || day(a) - day(b) || a.name.localeCompare(b.name));
}

/** "Food, due Fri 18 Dec, 30 000". */
export function choiceNote(i: PlanItem): string {
  const day = i.dueDates[0] ?? i.due;
  return [i.type === 'Savings' ? 'Savings' : i.bucketName, day ? `due ${shortDay(day)}` : '', amount(i.planned)].filter(Boolean).join(', ');
}

// ---- When less arrives than was planned ----

/** Shares a smaller amount out over the plan: the soonest first, the last one short. */
export function fitPlan(uses: { itemId: string; amount: number; due: Date | null }[], arrived: number): Map<string, number> {
  let left = r2(arrived);
  const out = new Map<string, number>();
  for (const u of [...uses].sort((a, b) => (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity))) {
    const take = r2(Math.min(u.amount, Math.max(0, left)));
    out.set(u.itemId, take);
    left = r2(left - take);
  }
  return out;
}

/** What a loan costs each month: the dated repayments its plan makes. */
export function repaymentDates(total: number, each: number, first: Date): { date: Date; amount: number }[] {
  if (!(total > 0) || !(each > 0)) return [];
  const out: { date: Date; amount: number }[] = [];
  let left = r2(total);
  // Five years at most: anything longer is not a plan someone types by hand.
  for (let n = 0; left > 0.5 && n < 60; n++) {
    const last = new Date(first.getFullYear(), first.getMonth() + n + 1, 0).getDate();
    const pay = r2(Math.min(each, left));
    out.push({ date: new Date(first.getFullYear(), first.getMonth() + n, Math.min(first.getDate(), last)), amount: pay });
    left = r2(left - pay);
  }
  return out;
}

/** The repayments a loan planned, once it brings in more or less: the last ones give way, or one more is added. */
export function fitRepayments(list: { date: Date; amount: number }[], arrived: number): { date: Date; amount: number }[] {
  if (!list.length) return [];
  const out: { date: Date; amount: number }[] = [];
  let left = r2(arrived);
  for (const r of [...list].sort((a, b) => a.date.getTime() - b.date.getTime())) {
    if (left <= 0.5) break;
    const pay = r2(Math.min(r.amount, left));
    out.push({ date: r.date, amount: pay });
    left = r2(left - pay);
  }
  if (left > 0.5) {
    const last = out[out.length - 1];
    out.push(...repaymentDates(left, Math.max(...list.map((r) => r.amount)), new Date(last.date.getFullYear(), last.date.getMonth() + 1, Math.min(last.date.getDate(), new Date(last.date.getFullYear(), last.date.getMonth() + 2, 0).getDate()))));
  }
  return out;
}
