// What a wallet's money is made of (design page Wallets, section 9): free
// money, returns from each investment, and savings. Spending uses free
// money first, then returns, oldest first; savings stay put. Worked out
// from the wallet's history. Pure, tested in test/moneyInvestments.test.ts.

import type { InvestmentPart } from '@/src/core/shared/firestore/types';

export interface WalletFlowIn {
  date: Date;
  /** Money in positive. */
  amount: number;
  investment?: { id: string; part: InvestmentPart } | null;
}

export interface WalletPart {
  kind: 'free' | 'returns' | 'savings';
  /** The investment, for returns. */
  investmentId: string | null;
  amount: number;
  /** Of the whole balance, 0 to 1. */
  share: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Returns still in the wallet, by investment, oldest first. */
export function returnsHeld(flows: WalletFlowIn[], balance: number, locked = 0): Map<string, number> {
  const held = new Map<string, number>();
  // What was there before the first entry read is free money.
  let running = balance - flows.reduce((s, f) => s + f.amount, 0);
  const oldestFirst = flows.map((f, i) => ({ f, i })).sort((a, b) => a.f.date.getTime() - b.f.date.getTime() || b.i - a.i);
  for (const { f } of oldestFirst) {
    running += f.amount;
    const id = f.investment?.id;
    if (id && f.investment?.part === 'return') held.set(id, (held.get(id) ?? 0) + f.amount);
    if (id && f.investment?.part === 'reinvested') held.set(id, Math.max(0, (held.get(id) ?? 0) + f.amount));
    fit(held, running);
  }
  fit(held, balance - locked);
  return new Map([...held].filter(([, n]) => n > 0.5).map(([id, n]) => [id, r2(n)]));
}

/** Never more returns than money: what is over was spent, oldest investment first. */
function fit(held: Map<string, number>, room: number) {
  let over = [...held.values()].reduce((s, n) => s + n, 0) - Math.max(0, room);
  for (const [id, n] of held) {
    if (over <= 0) return;
    const gone = Math.min(n, over);
    held.set(id, n - gone);
    over -= gone;
  }
}

/** The parts, free money first. Returns of an investment that was deleted count as free money. */
export function walletParts(wallet: { balance: number; locked: number; savings: boolean }, held: Map<string, number>, known: (id: string) => boolean): WalletPart[] {
  const balance = Math.max(0, wallet.balance);
  const part = (kind: WalletPart['kind'], investmentId: string | null, amount: number): WalletPart => ({ kind, investmentId, amount: r2(amount), share: balance > 0 ? amount / balance : 0 });
  const returns = [...held].filter(([id]) => known(id)).map(([id, n]) => part('returns', id, n));
  const rest = balance - returns.reduce((s, p) => s + p.amount, 0);
  const savings = wallet.savings ? rest : Math.min(Math.max(0, wallet.locked), rest);
  return [part('free', null, rest - savings), ...returns, part('savings', null, savings)].filter((p) => p.amount > 0.5);
}
