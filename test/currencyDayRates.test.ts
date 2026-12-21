// Currency (build brief D4): each entry at its own day's rate, cash at the
// rate of the exchange that produced it, switching back and forth, a missing rate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { againstMarket, exchangeRateToBase, frozenRate, ratesFromMarket, toDisplayAt, type CurrencyContext } from '../src/core/shared/firestore/currency';

const ctx = (display: string): CurrencyContext => ({
  base: 'XAF',
  display,
  rates: { USD: 600, NGN: 0.4, EUR: 655.96 },
  history: { '2026-09-07': { USD: 560, NGN: 0.38, EUR: 655.96 }, '2026-12-12': { USD: 590, NGN: 0.39, EUR: 655.96 } },
});

test("a card payment converts at the market rate on the day it happened", () => {
  const sept = new Date(2026, 8, 7, 12);
  assert.equal(toDisplayAt(ctx('XAF'), 24, 'USD', { date: sept }), 13440);
  // In naira: 24 USD -> 13 440 FCFA at that day's USD rate, then at that day's NGN rate.
  assert.equal(toDisplayAt(ctx('NGN'), 24, 'USD', { date: sept }), 35368.42);
  // With no day of its own, today's rate.
  assert.equal(toDisplayAt(ctx('XAF'), 24, 'USD'), 14400);
  // 24 dollars shown in dollars stays 24, never 24 naira.
  assert.equal(toDisplayAt(ctx('USD'), 24, 'USD', { date: sept, rateToBase: 590 }), 24);
});

test('cash converts at the rate of the exchange that produced it', () => {
  const exchanges = [
    { id: 'x1', date: new Date(2026, 11, 12, 9), toAccountId: 'eurocash', toCurrency: 'EUR', rateToBase: 700 },
    { id: 'x0', date: new Date(2026, 8, 1), toAccountId: 'eurocash', toCurrency: 'EUR', rateToBase: 690 },
  ];
  const later = frozenRate(ctx('XAF'), { currency: 'EUR', walletId: 'eurocash', date: new Date(2026, 11, 14) }, exchanges);
  assert.deepEqual(later, { rateToBase: 700, rateSource: 'exchange', exchangeId: 'x1' });
  const before = frozenRate(ctx('XAF'), { currency: 'EUR', walletId: 'eurocash', date: new Date(2026, 9, 1) }, exchanges);
  assert.equal(before?.exchangeId, 'x0');
  // A card in euros has no exchange: the market rate of its day.
  assert.deepEqual(frozenRate(ctx('XAF'), { currency: 'EUR', walletId: 'card', date: new Date(2026, 11, 12) }, exchanges), { rateToBase: 655.96, rateSource: 'market', exchangeId: null });
  // Home currency: nothing to freeze.
  assert.equal(frozenRate(ctx('XAF'), { currency: 'XAF', walletId: 'cash', date: new Date() }, exchanges), null);
  // 10 EUR spent from that cash shows as 7 000 FCFA, not at the market rate.
  assert.equal(toDisplayAt(ctx('XAF'), 10, 'EUR', { date: new Date(2026, 11, 14), rateToBase: later!.rateToBase }), 7000);
  // The exchange itself: 14 000 FCFA for 20 EUR is 700 a euro, 6.7% over the market.
  const r = exchangeRateToBase(ctx('XAF'), { fromAmount: 14000, fromCurrency: 'XAF', toAmount: 20, toCurrency: 'EUR' })!;
  assert.equal(r, 700);
  assert.equal(Math.round(againstMarket(r, 655.96)! * 1000) / 10, 6.7);
});

test('switching the display back and forth gives the same numbers', () => {
  const entry = { date: new Date(2026, 11, 12, 10), rateToBase: 700 };
  const first = toDisplayAt(ctx('XAF'), 10, 'EUR', entry);
  const inNaira = toDisplayAt(ctx('NGN'), 10, 'EUR', entry);
  assert.equal(toDisplayAt(ctx('XAF'), 10, 'EUR', entry), first);
  assert.equal(toDisplayAt(ctx('NGN'), 10, 'EUR', entry), inNaira);
  assert.equal(inNaira, 17948.72);
});

test('a missing rate shows the native amount', () => {
  assert.equal(toDisplayAt(ctx('XAF'), 50, 'GHS', { date: new Date(2026, 11, 12) }), 50);
  assert.equal(toDisplayAt({ ...ctx('KES'), rates: {} }, 5000, 'XAF'), 5000);
  assert.equal(frozenRate(ctx('XAF'), { currency: 'GHS', walletId: 'w', date: new Date() }, []), null);
  assert.deepEqual(ratesFromMarket({ result: 'error' }, ['USD']), {});
  assert.deepEqual(ratesFromMarket({ result: 'success', rates: { USD: 0.002, NGN: 2.5 } }, ['USD', 'NGN', 'GHS']), { USD: 500, NGN: 0.4 });
});
