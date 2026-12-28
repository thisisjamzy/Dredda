// Home's figures (handover, Home page 61436). Pure: the hook in
// ../api/useHome.ts gathers the data, this works it out. Tested in
// test/moneyHome.test.ts with the design's sample month.

import { upcomingLines } from '@/src/core/viewmodels/home';

/** The twelve card colours (build brief A0), kept as `cardTone` on the wallet. */
export const WALLET_TONES = ['red', 'wine', 'black', 'gunmetal', 'slate', 'silver', 'offwhite', 'forest', 'ocean', 'plum', 'ochre', 'clay'] as const;
export type WalletTone = (typeof WALLET_TONES)[number];

/** The pale colours carry black text; the rest white. */
export const isLightTone = (tone: WalletTone) => tone === 'silver' || tone === 'offwhite' || tone === 'ochre';

export interface HomeWallet {
  id: string;
  name: string;
  type: string;
  /** The colour chosen for the card; else the type's. */
  tone?: WalletTone;
  /** A colour of their own, over the tone. */
  colour?: string | null;
  /** Display currency. */
  balance: number;
  locked: number;
  frozen: boolean;
  notSpendable: boolean;
}

export interface HomeItem {
  key: string;
  bucketId: string;
  bucketName: string;
  name: string;
  type: string;
  archived: boolean;
  closed: boolean;
  due: Date | null;
  dueDates: Date[];
  unitAmount: number;
  available: number;
  actual: number;
  accountId: string | null;
}

const SAVINGS = 'Savings Account';
const isSavings = (w: HomeWallet) => w.type === SAVINGS;
export const spendableOf = (w: HomeWallet) => (w.frozen || w.notSpendable || isSavings(w) ? 0 : Math.max(0, w.balance - w.locked));

/** Card colours, in the order the design shows them. */
export function walletTone(type: string): WalletTone {
  if (type === 'Current Account' || type === 'Debit Card') return 'red';
  if (type === 'Mobile Money' || type === 'E-wallet') return 'black';
  if (type === SAVINGS) return 'offwhite';
  if (/card/i.test(type)) return 'slate';
  return 'gunmetal';
}

const TONE_ORDER: readonly WalletTone[] = WALLET_TONES;

export function orderWallets<T extends HomeWallet>(wallets: T[]): T[] {
  return [...wallets].sort((a, b) => TONE_ORDER.indexOf(a.tone ?? walletTone(a.type)) - TONE_ORDER.indexOf(b.tone ?? walletTone(b.type)) || b.balance - a.balance);
}

/** Money missing after the balance checks, or 0. A check that found more
 *  than was recorded leaves nothing to account for. */
export const unaccountedOf = (gap: number) => (gap > 0.5 ? gap : 0);

export interface Balance {
  total: number;
  spendable: number;
  savings: number;
  walletCount: number;
}

export function balanceOf(wallets: HomeWallet[]): Balance {
  return {
    total: wallets.reduce((s, w) => s + w.balance, 0),
    spendable: wallets.reduce((s, w) => s + spendableOf(w), 0),
    // Blocking a wallet turns its money into savings (handover, Money and wallets).
    savings: wallets.filter((w) => isSavings(w) || w.frozen || w.notSpendable).reduce((s, w) => s + w.balance, 0),
    walletCount: wallets.length,
  };
}

export interface Payment {
  key: string;
  name: string;
  due: Date;
  amount: number;
  accountId: string | null;
}

/** Unpaid payments left this month, soonest first. */
export function paymentsLeft(items: HomeItem[]): Payment[] {
  return upcomingLines(items, Number.POSITIVE_INFINITY).map((i) => ({
    key: i.key,
    name: i.name,
    due: i.due!,
    amount: i.available - i.actual,
    accountId: i.accountId,
  }));
}

export interface Bills {
  total: number;
  count: number;
}

export function billsOf(payments: Payment[]): Bills {
  return { total: payments.reduce((s, p) => s + p.amount, 0), count: payments.length };
}

export interface MoneyToMove {
  amount: number;
  /** The first due date the wallet cannot cover. */
  by: Date;
  fromId: string;
  toId: string;
  inWallet: number;
  billsDue: number;
}

/** The wallet that runs short first, and the spendable wallet with the
 *  most to spare to cover it. Null when every bill is covered. */
export function moneyToMove(wallets: HomeWallet[], payments: Payment[]): MoneyToMove | null {
  const byWallet = new Map<string, Payment[]>();
  for (const p of payments) {
    if (!p.accountId) continue;
    byWallet.set(p.accountId, [...(byWallet.get(p.accountId) ?? []), p]);
  }

  let worst: MoneyToMove | null = null;
  for (const w of wallets) {
    const due = byWallet.get(w.id);
    if (!due) continue;
    const have = spendableOf(w);
    const billsDue = due.reduce((s, p) => s + p.amount, 0);
    const short = billsDue - have;
    if (short <= 0.5) continue;
    let running = 0;
    const by = due.find((p) => (running += p.amount) > have + 0.5)!.due;
    if (!worst || by < worst.by) worst = { amount: short, by, fromId: '', toId: w.id, inWallet: have, billsDue };
  }
  if (!worst) return null;

  const spare = (w: HomeWallet) => spendableOf(w) - (byWallet.get(w.id) ?? []).reduce((s, p) => s + p.amount, 0);
  const from = wallets.filter((w) => w.id !== worst.toId && spare(w) > 0.5).sort((a, b) => spare(b) - spare(a))[0];
  return from ? { ...worst, fromId: from.id } : null;
}

export type DayMark = 'due' | 'paid';

/** Calendar dots for one month: a red dot where a payment is still due,
 *  a grey one where everything due that day is paid. */
export function dayMarks(items: HomeItem[]): Map<number, DayMark> {
  const marks = new Map<number, DayMark>();
  for (const i of items) {
    if (i.type === 'Income' || i.archived || i.dueDates.length === 0) continue;
    const dates = [...i.dueDates].sort((a, b) => a.getTime() - b.getTime());
    const paidCount = i.unitAmount > 0 ? Math.floor((i.actual + 0.5) / i.unitAmount) : i.actual >= i.available - 0.5 ? dates.length : 0;
    dates.forEach((d, n) => {
      const day = d.getDate();
      const paid = n < paidCount || i.closed;
      if (!paid) marks.set(day, 'due');
      else if (!marks.has(day)) marks.set(day, 'paid');
    });
  }
  return marks;
}

export interface Slice {
  key: string;
  name: string;
  amount: number;
}

/** Spending this month by basket, largest first. Up to four baskets; the
 *  rest join "Everything else". */
export function whereItWent(items: HomeItem[], unplanned: number, max = 4): { total: number; slices: Slice[] } {
  const byBasket = new Map<string, Slice>();
  for (const i of items) {
    if (i.type !== 'Expense' || i.actual <= 0.5) continue;
    const s = byBasket.get(i.bucketId) ?? { key: i.bucketId, name: i.bucketName, amount: 0 };
    s.amount += i.actual;
    byBasket.set(i.bucketId, s);
  }
  const sorted = [...byBasket.values()];
  if (unplanned > 0.5) sorted.push({ key: 'unplanned', name: 'Not planned', amount: unplanned });
  sorted.sort((a, b) => b.amount - a.amount);
  const total = sorted.reduce((s, x) => s + x.amount, 0);
  if (sorted.length <= max) return { total, slices: sorted };
  const rest = sorted.slice(max - 1).reduce((s, x) => s + x.amount, 0);
  return { total, slices: [...sorted.slice(0, max - 1), { key: 'rest', name: 'Everything else', amount: rest }] };
}
