// The Wallets page (handover, Wallets page 90996): the kinds of wallet,
// what each card looks like, where the money sits, what blocking changes,
// the wallet filters and the checks a new or edited wallet must pass.
// Pure; tested in test/moneyWallets.test.ts.

import type { FieldDef, ListQuery } from '@/src/core/shared/listQuery/engine';
import { WALLET_TONES, walletTone, type WalletTone } from './home';

/** The types a new wallet can be, in the order the form shows them. */
export const WALLET_TYPES = ['Current Account', 'Mobile Money', 'Cash', 'Savings Account', 'Prepaid Card'] as const;
export type WalletType = (typeof WALLET_TYPES)[number];

/** What a wallet is for. Kept as `use` on the wallet; Dreda ignores it. */
export const WALLET_USES = ['Everyday spending', 'Bills', 'Savings', 'Business', 'Family', 'Other'] as const;

/** The twelve card colours, in the order the colour picker shows them. */
export const CARD_TONES: readonly WalletTone[] = WALLET_TONES;

export const CARD_TONE_NAMES: Record<WalletTone, string> = {
  red: 'Red',
  wine: 'Wine',
  black: 'Black',
  gunmetal: 'Gunmetal',
  slate: 'Slate',
  silver: 'Silver',
  offwhite: 'Off-white',
  forest: 'Forest',
  ocean: 'Ocean',
  plum: 'Plum',
  ochre: 'Ochre',
  clay: 'Clay',
};

/** The five colours Dredda wrote before there were twelve, read as their new names. */
const OLD_TONES: Record<string, WalletTone> = { brand: 'red', dark: 'black', gunmetal: 'gunmetal', grey: 'slate', light: 'offwhite' };

/** One wallet as the Wallets pages use it (display currency). */
export interface WalletView {
  id: string;
  name: string;
  shortName: string;
  type: string;
  use: string | null;
  balance: number;
  locked: number;
  /** Blocked as savings: Dreda's notSpendable or frozen. */
  blocked: boolean;
  frozen: boolean;
  tone: WalletTone;
  /** A colour of their own, over the tone. */
  colour?: string | null;
  startingBalance: number;
  createdAt: Date | null;
}

export const isSavingsType = (type: string) => type === 'Savings Account';

/** Money that counts as savings: a savings wallet or a blocked one. */
export const countsAsSavings = (w: Pick<WalletView, 'type' | 'blocked'>) => w.blocked || isSavingsType(w.type);

/** A colour of their own (James, 28 December 2026): a hex kept as `cardTone`, or null. */
export function customColourOf(chosen?: string | null): string | null {
  return chosen && /^#[0-9a-f]{6}$/i.test(chosen) ? chosen.toUpperCase() : null;
}

/** Light enough that the card needs dark text. */
export function isLightColour(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45;
}

/** The card's colour: the one chosen, else the type's. */
export function toneOf(type: string, chosen?: string | null): WalletTone {
  if (chosen && (CARD_TONES as readonly string[]).includes(chosen)) return chosen as WalletTone;
  return (chosen && OLD_TONES[chosen]) || walletTone(type);
}

/** Savings and blocked wallets wear the leaf; every other card the coin. */
export const patternOf = (w: Pick<WalletView, 'type' | 'blocked'>): 'coin' | 'growth' => (countsAsSavings(w) ? 'growth' : 'coin');

/**
 * The abbreviation a new wallet gets for charts: a short all-capitals first
 * word as it is ("MTN"), else the first letter and the next consonants
 * ("Cash" CSH, "Rainy day" RNY). The person can change it.
 */
export function abbreviate(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (/^[A-Z0-9]{2,5}$/.test(words[0])) return words[0];
  const letters = words.join('').replace(/[^A-Za-z0-9]/g, '');
  const first = letters.charAt(0);
  const rest = letters.slice(1).replace(/[aeiouAEIOU]/g, '');
  return (first + rest).slice(0, 3).toUpperCase();
}

/** Names are kept unique, ignoring case and spaces at the ends. */
export function nameTaken(name: string, wallets: { id: string; name: string }[], exceptId?: string): boolean {
  const n = name.trim().toLowerCase();
  return n.length > 0 && wallets.some((w) => w.id !== exceptId && w.name.trim().toLowerCase() === n);
}

export function abbreviationTaken(short: string, wallets: { id: string; shortName: string }[], exceptId?: string): boolean {
  const s = short.trim().toUpperCase();
  return s.length > 0 && wallets.some((w) => w.id !== exceptId && w.shortName.trim().toUpperCase() === s);
}

/** What a wallet's money is worth to spend now. */
export function spendableIn(w: Pick<WalletView, 'type' | 'blocked' | 'balance' | 'locked'>): number {
  return countsAsSavings(w) ? 0 : Math.max(0, w.balance - w.locked);
}

export interface Split {
  total: number;
  spendable: number;
  savings: number;
}

/** Account balance, spendable and savings. Locked parts count as savings. */
export function splitOf(wallets: Pick<WalletView, 'type' | 'blocked' | 'balance' | 'locked'>[]): Split {
  const total = wallets.reduce((s, w) => s + w.balance, 0);
  const spendable = wallets.reduce((s, w) => s + spendableIn(w), 0);
  const savings = wallets.reduce((s, w) => s + (countsAsSavings(w) ? w.balance : Math.min(w.locked, Math.max(0, w.balance))), 0);
  return { total, spendable, savings };
}

/** What blocking (or unblocking) one wallet would do to the two totals. */
export function blockEffect(wallets: WalletView[], id: string, block: boolean): { before: Split; after: Split } {
  const before = splitOf(wallets);
  const after = splitOf(wallets.map((w) => (w.id === id ? { ...w, blocked: block } : w)));
  return { before, after };
}

export interface SitsBar {
  id: string;
  label: string;
  balance: number;
  /** Width against the biggest wallet, 0 to 1. */
  share: number;
  savings: boolean;
}

/** "Where your money sits": one bar per wallet, in the cards' order. */
export function whereMoneySits(wallets: WalletView[]): SitsBar[] {
  const most = Math.max(1, ...wallets.map((w) => Math.abs(w.balance)));
  return wallets.map((w) => ({
    id: w.id,
    label: w.shortName || abbreviate(w.name),
    balance: w.balance,
    share: Math.max(0, w.balance) / most,
    savings: countsAsSavings(w),
  }));
}

// ---- Filters (the funnel on "Your wallets") ----

const TYPE_LABELS: Record<string, string> = { 'Debit Card': 'Debit Card', 'E-wallet': 'E-wallet' };

export function walletFields(wallets: WalletView[]): FieldDef<WalletView>[] {
  const types = [...new Set([...WALLET_TYPES, ...wallets.map((w) => w.type)])];
  const uses = [...new Set([...WALLET_USES, ...wallets.map((w) => w.use).filter((u): u is string => Boolean(u))])];
  return [
    { id: 'type', label: 'Type', type: 'select', get: (w) => w.type, options: types.map((t) => ({ value: t, label: TYPE_LABELS[t] ?? t })) },
    {
      id: 'spendable',
      label: 'Spendable or blocked',
      type: 'select',
      get: (w) => (countsAsSavings(w) ? 'blocked' : 'spendable'),
      options: [
        { value: 'spendable', label: 'Spendable' },
        { value: 'blocked', label: 'Blocked as savings' },
      ],
    },
    { id: 'use', label: 'Used for', type: 'select', get: (w) => w.use, options: uses.map((u) => ({ value: u, label: u })) },
    { id: 'amount', label: 'Amount', type: 'currency', get: (w) => w.balance },
    { id: 'name', label: 'Name', type: 'text', get: (w) => w.name, searchable: true },
  ];
}

/** The cards' own order: by colour as the design lays them out, then the biggest first. */
export const WALLET_DEFAULTS: ListQuery = { filters: [], advanced: null, sorts: [], search: '' };

export const WALLETS_LIST_ID = 'wallets-cards';

const TONE_ORDER: readonly WalletTone[] = WALLET_TONES;

export function orderCards<T extends Pick<WalletView, 'tone' | 'balance' | 'type' | 'blocked'>>(wallets: T[]): T[] {
  const rank = (w: T) => (countsAsSavings(w) ? TONE_ORDER.length : TONE_ORDER.indexOf(w.tone));
  return [...wallets].sort((a, b) => rank(a) - rank(b) || b.balance - a.balance);
}

/** "4 wallets, 600 000 FCFA in all". */
export function walletCount(n: number): string {
  return `${n} ${n === 1 ? 'wallet' : 'wallets'}`;
}

export interface NameProblems {
  name: string | null;
  shortName: string | null;
}

/** What stops a wallet's name and abbreviation being saved, in plain words. */
export function nameProblems(nameIn: string, shortIn: string, wallets: { id: string; name: string; shortName: string }[], exceptId?: string): NameProblems {
  const name = nameIn.trim();
  const short = shortIn.trim().toUpperCase();
  const sameName = wallets.find((w) => w.id !== exceptId && w.name.trim().toLowerCase() === name.toLowerCase());
  const sameShort = wallets.find((w) => w.id !== exceptId && w.shortName.trim().toUpperCase() === short);
  return {
    name: !name ? 'Give this wallet a name.' : sameName ? `You already have a wallet called ${sameName.name}. Try another name.` : null,
    shortName: !short ? 'Give it a short name for charts.' : sameShort ? `${short} is already used by ${sameShort.name}.` : null,
  };
}

/** "25 000" or "25,000" to 25000; anything else that is not a positive number to 0. */
export function amountOf(text: string): number {
  const n = Number(text.replace(/[\s,\u202f\u00a0]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}
