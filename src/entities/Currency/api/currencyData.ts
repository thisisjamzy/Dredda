'use client';

// Currency: each day's market rates, which the ledger keeps, the currency
// shown, and money exchanged between two wallets, which is a transfer with
// what left and what arrived.

import { useEffect, useMemo } from 'react';
import { setDoc } from 'firebase/firestore';
import { Draft, useLedgerData, type LedgerState } from '@/src/core/ledger/client';
import { dayFromDate } from '@/src/core/ledger';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { dayKey, exchangeRateToBase, ratesFromMarket, type CurrencyContext, type ExchangeIn } from '@/src/core/shared/firestore/currency';
import { settingsRef } from '@/src/core/shared/firestore/refs';
import { usePreview } from '@/src/shared/lib/usePreview';
import { CURRENCY_CODES, unitOf } from '../model/currency';

const MARKET = 'https://open.er-api.com/v6/latest/';
const asked = new Set<string>();

/** Once a day, on the first open: today's market rates. A failed fetch keeps the last ones. */
export async function refreshDailyRates(l: Extract<LedgerState, { status: 'ready' }>, now = new Date()): Promise<boolean> {
  const day = dayKey(now);
  const home = l.ledger.homeCurrency;
  const key = `${l.ledger.id}:${day}`;
  if (asked.has(key) || l.role === 'viewer') return false;
  asked.add(key);
  try {
    if (l.rates.some((r) => r.id === day)) return false;
    const res = await fetch(`${MARKET}${encodeURIComponent(home)}`);
    if (!res.ok) return false;
    const rates = ratesFromMarket(await res.json(), CURRENCY_CODES.filter((c) => c !== home));
    if (!Object.keys(rates).length) return false;
    await l.store.saveRates(day, rates, 'market');
    return true;
  } catch {
    return false;
  }
}

/** Runs the daily fetch for the open ledger. */
export function useDailyRates(): void {
  const preview = usePreview();
  const l = useLedgerData();
  useEffect(() => {
    if (preview === false && l.status === 'ready') void refreshDailyRates(l);
  }, [preview, l]);
}

export async function setDisplayCurrency(uid: string, code: string): Promise<void> {
  await setDoc(settingsRef(uid), { displayCurrency: code }, { merge: true });
}

export interface Exchange extends ExchangeIn {
  fromAccountId: string;
  fromAmount: number;
  fromCurrency: string;
  toAmount: number;
  transferId: string;
}

/** Money exchanged, newest first: every transfer where what arrived is in another currency. */
export function useExchanges(sample: Exchange[]): { loading: boolean; rows: Exchange[] } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const l = useLedgerData();
  const book = l.status === 'ready' ? l.book : null;
  const rows = useMemo(() => {
    const list: Exchange[] = preview
      ? sample
      : (book?.active ?? []).flatMap((e) => {
          if (e.type !== 'transfer' || e.toAmount == null) return [];
          const [from, to] = [book!.wallet.get(e.fromWalletId!), book!.wallet.get(e.toWalletId!)];
          const home = book!.ledger.homeCurrency;
          const fromRate = !from || from.currency === home ? 1 : e.rateToBase;
          return [{ id: e.id, transferId: e.id, date: e.at.toDate(), fromAccountId: e.fromWalletId!, fromAmount: e.amount, fromCurrency: from?.currency ?? home, toAccountId: e.toWalletId!, toAmount: e.toAmount, toCurrency: to?.currency ?? home, rateToBase: fromRate == null ? 0 : (e.amount * fromRate) / e.toAmount }];
        });
    return [...list].sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [preview, sample, book]);
  return { loading: preview === null || (!preview && Boolean(user) && l.status === 'loading'), rows };
}

export interface ExchangeDraft {
  date: Date;
  fromAccountId: string;
  fromAmount: number;
  fromCurrency: string;
  toAccountId: string;
  toAmount: number;
  toCurrency: string;
}

/** Record an exchange: one transfer that takes fromAmount and brings toAmount into the other wallet. */
export async function recordExchange(_uid: string, x: ExchangeDraft, ctx: CurrencyContext): Promise<string> {
  const rate = exchangeRateToBase(ctx, x);
  if (rate == null) throw new Error(`There is no rate for ${x.fromCurrency} yet. Add one in Settings first.`);
  const d = new Draft();
  const from = x.fromCurrency === ctx.base ? null : (rate * x.toAmount) / x.fromAmount;
  const e = d.addEntry({
    type: 'transfer',
    day: dayFromDate(x.date),
    description: `Exchanged ${x.fromAmount} ${unitOf(x.fromCurrency)} for ${x.toAmount} ${unitOf(x.toCurrency)}`,
    fromWalletId: x.fromAccountId,
    toWalletId: x.toAccountId,
    amount: x.fromAmount,
    toAmount: x.toAmount,
    rateToBase: from,
    rateSource: from == null ? null : 'market',
  });
  await d.save();
  return e.id;
}
