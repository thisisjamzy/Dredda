'use client';

// Currency in Firestore (build brief D4): each day's market rates, the
// display currency, exchanges, and the rate an entry keeps.

import { useEffect, useMemo } from 'react';
import { doc, getDoc, getDocs, query, serverTimestamp, Timestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { accountRef, exchangeRateRef, exchangesRef, rateHistoryRef, settingsRef } from '@/src/core/shared/firestore/refs';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { runRefTransaction } from '@/src/core/shared/refs/registry';
import { writeTransferContribution } from '@/src/core/shared/firestore/aggregation';
import { dayKey, exchangeRateToBase, frozenRate, ratesFromMarket, type CurrencyContext, type ExchangeIn } from '@/src/core/shared/firestore/currency';
import { usePreview } from '@/src/shared/lib/usePreview';
import { CURRENCY_CODES, unitOf } from '../model/currency';

const MARKET = 'https://open.er-api.com/v6/latest/';
const asked = new Set<string>();

/** Once a day, on the first open: today's market rates into exchangeRates
 *  (Dreda's docs) and rateHistory/{day}. A failed fetch keeps the last rates. */
export async function refreshDailyRates(uid: string, home: string, now = new Date()): Promise<boolean> {
  const day = dayKey(now);
  const key = `${uid}:${day}`;
  if (asked.has(key)) return false;
  asked.add(key);
  try {
    if ((await getDoc(rateHistoryRef(uid, day))).exists()) return false;
    const res = await fetch(`${MARKET}${encodeURIComponent(home)}`);
    if (!res.ok) return false;
    const rates = ratesFromMarket(await res.json(), CURRENCY_CODES.filter((c) => c !== home));
    if (!Object.keys(rates).length) return false;
    const batch = writeBatch(getFirebaseFirestore());
    for (const [code, rateToBase] of Object.entries(rates)) batch.set(exchangeRateRef(uid, code), { rateToBase, notes: 'Market rate, open.er-api.com', updatedAt: serverTimestamp() });
    batch.set(rateHistoryRef(uid, day), { rates, source: 'market' });
    await batch.commit();
    return true;
  } catch {
    return false;
  }
}

/** Runs the daily fetch for the signed-in account. */
export function useDailyRates(home: string | null): void {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  useEffect(() => {
    if (uid && home) void refreshDailyRates(uid, home);
  }, [uid, home]);
}

export async function setDisplayCurrency(uid: string, code: string): Promise<void> {
  await updateDoc(settingsRef(uid), { displayCurrency: code });
}

export interface Exchange extends ExchangeIn {
  fromAccountId: string;
  fromAmount: number;
  fromCurrency: string;
  toAmount: number;
  transferId: string;
}

type Row = Omit<Exchange, 'date'> & { date?: Timestamp };
const exchangeOf = (r: Row): Exchange => ({ ...r, date: r.date?.toDate() ?? new Date() });

export function useExchanges(sample: Exchange[]): { loading: boolean; rows: Exchange[] } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data, loading } = useFirestoreCollection<Row>(useMemo(() => (uid ? query(exchangesRef(uid)) : null), [uid]));
  const rows = useMemo(() => (preview ? sample : data.map(exchangeOf)).sort((a, b) => b.date.getTime() - a.date.getTime()), [preview, sample, data]);
  return { loading: preview === null || (!preview && loading), rows };
}

async function exchangesInto(uid: string, walletId: string): Promise<ExchangeIn[]> {
  const snap = await getDocs(query(exchangesRef(uid), where('toAccountId', '==', walletId)));
  return snap.docs.map((d) => exchangeOf({ ...(d.data() as Row), id: d.id }));
}

/** The rate an entry from or into this wallet keeps (build brief D4): null
 *  for the home currency, so most saves read only the wallet. */
export async function rateFor(uid: string, walletId: string, date: Date, ctx: CurrencyContext) {
  const wallet = await getDoc(accountRef(uid, walletId));
  const currency = (wallet.data()?.currency as string | undefined) || ctx.base;
  if (currency === ctx.base) return null;
  return frozenRate(ctx, { currency, walletId, date }, await exchangesInto(uid, walletId));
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

/** Record an exchange: one transfer that takes fromAmount and credits the
 *  other wallet with toAmount, and exchanges/{id}, in one transaction. */
export async function recordExchange(uid: string, x: ExchangeDraft, ctx: CurrencyContext): Promise<string> {
  const rateToBase = exchangeRateToBase(ctx, x);
  if (rateToBase == null) throw new Error(`There is no rate for ${x.fromCurrency} yet. Add one in Settings first.`);
  const transferId = crypto.randomUUID();
  const exchangeRef = doc(exchangesRef(uid));
  const fromRate = x.fromCurrency === ctx.base ? null : await rateFor(uid, x.fromAccountId, x.date, ctx);
  await runRefTransaction(getFirebaseFirestore(), async (tx) => {
    const [fromSnap, toSnap] = await Promise.all([tx.get(accountRef(uid, x.fromAccountId)), tx.get(accountRef(uid, x.toAccountId))]);
    writeTransferContribution(
      tx,
      uid,
      {
        id: transferId,
        date: x.date,
        description: `Exchanged ${x.fromAmount} ${unitOf(x.fromCurrency)} for ${x.toAmount} ${unitOf(x.toCurrency)}`,
        fromAccountId: x.fromAccountId,
        toAccountId: x.toAccountId,
        amount: x.fromAmount,
        charges: 0,
        kind: 'Wallet to wallet',
        createdBy: uid,
        toAmount: x.toAmount,
        toCurrency: x.toCurrency,
        rate: fromRate,
      },
      fromSnap.data(),
      toSnap.data(),
    );
    tx.set(exchangeRef, { date: Timestamp.fromDate(x.date), fromAccountId: x.fromAccountId, fromAmount: x.fromAmount, fromCurrency: x.fromCurrency, toAccountId: x.toAccountId, toAmount: x.toAmount, toCurrency: x.toCurrency, rateToBase, transferId });
  });
  return exchangeRef.id;
}
