// What Search finds (design page Settings, 6 Search): transactions, baskets
// and their items, pages and wallets, and what can be done with a match.
// Pure; tested in test/search.test.ts.

import type { BasketPlan } from '@/src/entities/Money/model/baskets';
import { marked, shortDay, shortMonth } from '@/src/entities/Money/model/format';
import type { LedgerRow } from '@/src/entities/Money/model/ledger';
import { payLink, type PlannedPayment } from '@/src/entities/Money/model/payments';

export interface SearchPage {
  label: string;
  href: string;
}

export type HitIcon = 'recent' | 'page' | 'wallet' | 'out' | 'in' | 'move' | 'save' | 'basket' | 'new' | 'pay';

export interface Hit {
  key: string;
  icon: HitIcon;
  title: string;
  note?: string;
  /** At the end of the row. Money is marked, so it can be hidden. */
  end?: string;
  href: string;
}

export interface HitGroup {
  label: string;
  hits: Hit[];
}

export interface SearchSource {
  rows: LedgerRow[];
  plans: BasketPlan[];
  payments: PlannedPayment[];
  wallets: { id: string; name: string }[];
  pages: SearchPage[];
  /** yyyy-MM */
  month: string;
}

const MOST = 4;
const ROW_ICON: Record<LedgerRow['kind'], HitIcon> = { expense: 'out', income: 'in', transfer: 'move', savings: 'save' };

/** Lower case with no accents, so "epargne" finds "Épargne". */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** 0: starts with it. 1: a word starts with it. 2: has it somewhere. null: no. */
function rank(text: string, asked: string): number | null {
  const at = plain(text).indexOf(asked);
  if (at < 0) return null;
  return at === 0 ? 0 : plain(text).includes(` ${asked}`) ? 1 : 2;
}

/** The best matches first; equal ones keep their order. */
function best<T>(list: T[], asked: string, texts: (x: T) => string[]): T[] {
  return list
    .map((x, i) => {
      const ranks = texts(x).map((t, depth) => {
        const r = rank(t, asked);
        return r === null ? Infinity : r + depth * 3;
      });
      return { x, i, r: Math.min(...ranks) };
    })
    .filter((m) => m.r < Infinity)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((m) => m.x);
}

interface Item {
  plan: BasketPlan;
  itemId: string;
  name: string;
  /** The month it next plans something, and how much. */
  month: string;
  amount: number;
}

/** Each basket item once, at the month it is next planned (or was last planned). */
function itemsOf(plans: BasketPlan[], month: string): Item[] {
  return plans.flatMap((plan) => {
    const months = Object.keys(plan.rows).sort();
    const order = [...months.filter((m) => m >= month), ...months.filter((m) => m < month).reverse()];
    const found = new Map<string, Item>();
    for (const m of order)
      for (const r of plan.rows[m]) {
        const item = found.get(r.itemId);
        if (!item) found.set(r.itemId, { plan, itemId: r.itemId, name: r.name, month: m, amount: r.amount });
        else if (item.month === m) item.amount += r.amount;
      }
    return [...found.values()];
  });
}

const NEW: Partial<Record<BasketPlan['flow'], string>> = { expense: 'expense', income: 'income', savings: 'savings' };

export function searchHits(text: string, s: SearchSource): HitGroup[] {
  const asked = plain(text);
  if (!asked) return [];

  const rows = best(s.rows, asked, (r) => [r.title, r.note, r.basket, r.category]).slice(0, MOST);
  const baskets = best(s.plans, asked, (p) => [p.name]).slice(0, MOST);
  const items = best(itemsOf(s.plans, s.month), asked, (i) => [i.name]).slice(0, MOST);
  const unpaid = best(
    s.payments.filter((p) => !p.paid && p.date && p.kind !== 'move'),
    asked,
    (p) => [p.name],
  );
  const add = items.filter((i) => NEW[i.plan.flow]).slice(0, 2);

  const groups: HitGroup[] = [
    {
      label: 'Transactions',
      hits: rows.map((r) => ({ key: `tx-${r.id}`, icon: ROW_ICON[r.kind], title: r.title, note: `${r.basket}, ${r.date.getDate()} ${shortMonth(r.date)}`, end: marked(Math.abs(r.amount)), href: r.href })),
    },
    {
      label: 'Baskets and items',
      hits: [
        ...baskets.map((p): Hit => ({ key: `basket-${p.id}`, icon: 'basket', title: p.name, note: 'Basket', href: `/baskets/${encodeURIComponent(p.id)}` })),
        ...items.map(
          (i): Hit => ({
            key: `item-${i.plan.id}-${i.itemId}`,
            icon: 'basket',
            title: i.name,
            note: `Item in ${i.plan.name}`,
            end: `${marked(i.amount)}${i.plan.shape !== 'once' && (i.plan.cadence === 'Monthly' || i.plan.cadence === 'Weekly') ? ' a month' : ''}`,
            href: `/budget/${encodeURIComponent(i.plan.id)}/${encodeURIComponent(i.itemId)}?month=${i.month}`,
          }),
        ),
      ].slice(0, MOST),
    },
    {
      label: 'Go to',
      hits: [
        ...best(s.pages, asked, (p) => [p.label]).map((p): Hit => ({ key: p.href, icon: 'page', title: p.label, href: p.href })),
        ...best(s.wallets, asked, (w) => [w.name]).map((w): Hit => ({ key: `wallet-${w.id}`, icon: 'wallet', title: w.name, note: 'Wallet', href: `/wallets/${encodeURIComponent(w.id)}` })),
      ].slice(0, MOST),
    },
    {
      label: 'Actions',
      hits: [
        ...add.map((i): Hit => {
          const q = new URLSearchParams({ type: NEW[i.plan.flow]!, basket: i.plan.id, item: i.itemId });
          return { key: `new-${i.plan.id}-${i.itemId}`, icon: 'new', title: `New ${NEW[i.plan.flow]} for ${i.name}`, href: `/new?${q}` };
        }),
        ...unpaid.slice(0, 2).map((p): Hit => ({ key: `pay-${p.key}`, icon: 'pay', title: `Pay ${p.name}, due ${(p.date ? shortDay(p.date) : 'this month')}`, end: marked(p.amount), href: payLink(p) })),
      ],
    },
  ];
  return groups.filter((g) => g.hits.length > 0);
}
