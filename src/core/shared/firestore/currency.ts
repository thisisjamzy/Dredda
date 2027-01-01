// Client-side display-currency conversion (PRD-FIREBASE.md section 8), the
// same principle sheets/Code.gs's buildCurrencyContext_/convert_/toDisplay_
// used server-side, now run entirely in the browser since the client reads
// exchangeRates live. Every account/transaction/transfer amount stays
// stored in its own native currency forever; this only ever affects what's
// rendered.

import type { FirestoreExchangeRate } from './types';

export interface CurrencyContext {
  base: string;
  display: string;
  rates: Record<string, number>;
  /** Dredda's own: rateHistory, each day's rateToBase by code (yyyy-MM-dd). */
  history?: Record<string, Record<string, number>>;
}

export function buildCurrencyContext(
  exchangeRates: FirestoreExchangeRate[],
  defaultCurrency: string,
  displayCurrency: string
): CurrencyContext {
  const rates: Record<string, number> = {};
  exchangeRates.forEach((rate) => {
    rates[rate.id] = rate.rateToBase;
  });
  return { base: defaultCurrency, display: displayCurrency || defaultCurrency, rates };
}

export function convert(amount: number, from: string, to: string, rates: Record<string, number>): number {
  if (!from || !to || from === to) return amount;
  const rFrom = rates[from];
  const rTo = rates[to];
  if (rFrom == null || rTo == null) return amount; // no configured rate, show native rather than throw
  return (amount * rFrom) / rTo;
}

/** The currency a basket item's amounts are in: its own, else its basket's. */
export function itemCurrencyOf(item: { currency?: string | null } | null | undefined, bucket: { currency?: string | null } | null | undefined, fallback = ''): string {
  return item?.currency || bucket?.currency || fallback;
}

export function toDisplay(ctx: CurrencyContext, amount: number, nativeCurrency: string): number {
  return round2(convert(amount, nativeCurrency, ctx.display, ctx.rates));
}

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

// ---- Dredda's own: each day's rate, and the rate frozen on an entry (build brief D4) ----

export type RateSource = 'market' | 'exchange';

/** "2026-12-15", in the device's own day. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** One unit of `code` in the home currency on `day`: that day's market rate,
 *  else today's. 1 for the home currency; null when there is no rate. */
export function rateOn(ctx: CurrencyContext, code: string, day?: string | null): number | null {
  if (!code || code === ctx.base) return 1;
  const r = (day ? ctx.history?.[day]?.[code] : undefined) ?? ctx.rates[code];
  return r != null && r > 0 ? r : null;
}

/** An entry's amount in the display currency: native to home at the rate
 *  frozen on it (else that day's market rate), then home to display at the
 *  display currency's rate on its day. An amount already in the display
 *  currency stays as it is; with a rate missing it stays native, as Dreda does. */
export function toDisplayAt(ctx: CurrencyContext, amount: number, native: string, at?: { date?: Date | null; rateToBase?: number | null } | null): number {
  const from = native || ctx.base;
  if (from === ctx.display) return round2(amount);
  const day = at?.date ? dayKey(at.date) : null;
  const toHome = from === ctx.base ? 1 : (at?.rateToBase && at.rateToBase > 0 ? at.rateToBase : rateOn(ctx, from, day));
  const fromHome = rateOn(ctx, ctx.display, day);
  if (toHome == null || fromHome == null) return round2(amount);
  return round2((amount * toHome) / fromHome);
}

/** Today's rates from open.er-api.com (1 home = rate units of each code),
 *  kept as rateToBase (1 unit = 1/rate home) for the codes asked for. */
export function ratesFromMarket(api: { result?: string; rates?: Record<string, number> }, codes: string[]): Record<string, number> {
  if (api.result !== 'success' || !api.rates) return {};
  const out: Record<string, number> = {};
  for (const code of codes) {
    const r = api.rates[code];
    if (typeof r === 'number' && r > 0) out[code] = 1 / r;
  }
  return out;
}

/** An exchange into a wallet, as the rate freezing reads it. */
export interface ExchangeIn {
  id: string;
  date: Date;
  toAccountId: string;
  toCurrency: string;
  rateToBase: number;
}

/** The rate an entry keeps for good when it is saved in a currency other
 *  than the home one: the latest exchange into its wallet on or before its
 *  day (cash at the rate you got), else that day's market rate. Null when
 *  it is in the home currency or no rate is known. */
export function frozenRate(
  ctx: CurrencyContext,
  entry: { currency: string; walletId: string; date: Date },
  exchanges: ExchangeIn[],
): { rateToBase: number; rateSource: RateSource; exchangeId: string | null } | null {
  if (!entry.currency || entry.currency === ctx.base) return null;
  const end = new Date(entry.date);
  end.setHours(23, 59, 59, 999);
  const last = exchanges
    .filter((x) => x.toAccountId === entry.walletId && x.toCurrency === entry.currency && x.date <= end && x.rateToBase > 0)
    .sort((a, b) => b.date.getTime() - a.date.getTime())[0];
  if (last) return { rateToBase: last.rateToBase, rateSource: 'exchange', exchangeId: last.id };
  const market = rateOn(ctx, entry.currency, dayKey(entry.date));
  return market == null ? null : { rateToBase: market, rateSource: 'market', exchangeId: null };
}

/** What one unit of the currency you got cost in the home currency, from the
 *  amounts given and got. Null when either side has no rate. */
export function exchangeRateToBase(ctx: CurrencyContext, x: { fromAmount: number; fromCurrency: string; toAmount: number; toCurrency: string; date?: Date }): number | null {
  if (!(x.fromAmount > 0) || !(x.toAmount > 0)) return null;
  const from = rateOn(ctx, x.fromCurrency, x.date ? dayKey(x.date) : null);
  return from == null ? null : (x.fromAmount * from) / x.toAmount;
}

/** How the rate you got compares with the market that day, as a share
 *  (0.067 is 6.7% more). Null without a market rate. */
export function againstMarket(rateToBase: number, market: number | null): number | null {
  return market && market > 0 ? rateToBase / market - 1 : null;
}

/** From the ledger's days of rates: the last one known of each, and every day's. */
export function currencyContextOf(days: { id: string; rates: Record<string, number> }[], home: string, shown: string): CurrencyContext {
  const rates: Record<string, number> = { [home]: 1 };
  for (const d of [...days].sort((a, b) => (a.id < b.id ? -1 : 1))) Object.assign(rates, d.rates);
  rates[home] = 1;
  return { base: home, display: shown || home, rates, history: Object.fromEntries(days.map((d) => [d.id, d.rates])) };
}
