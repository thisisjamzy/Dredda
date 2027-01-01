'use client';

// Small composed hooks every screen reuses instead of re-deriving the same
// query. useCurrencyContext in particular is the client-side equivalent of
// sheets/Code.gs's buildCurrencyContext_, see
// src/shared/firestore/currency.ts.
//
// Every query/ref here is keyed on the signed-in user's own uid (see
// refs.ts's header, each account has its own private data, nothing
// shared) and built through useMemo, never called inline in the hook body:
// an unmemoized DocumentReference/Query is a fresh object every render,
// which resubscribes useFirestoreDoc/useFirestoreCollection's effect every
// render and both sets state and depends on that same fresh object again, // an infinite render loop ("Maximum update depth exceeded"). While `user`
// itself is still resolving (useFirebaseUser's own async
// onAuthStateChanged), the query passed down is null and `loading` is
// forced true here rather than trusting useFirestoreCollection's null-query
// state (loading: false), that state means "intentionally no query" for
// callers like WalletDetail, not "not ready yet", and conflating them would
// make a screen think a signed-in user's data has finished loading (as
// empty) before their uid was even known.

import { useMemo } from 'react';
import { useFirestoreDoc } from './hooks';
import { settingsRef } from './refs';
import { currencyContextOf } from './currency';
import { useLedgerData, useRecords } from '@/src/core/ledger/client';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import type { FirestoreSettings } from './types';

/** The wallets in use. */
export function useAccounts() {
  return useRecords('accounts', (a) => !a.archived);
}

export function useCategories(transactionType?: 'Expense' | 'Income' | 'Savings') {
  return useRecords('categories', (c) => !c.archived && (!transactionType || c.transactionType === transactionType), [transactionType]);
}

export function useSettings() {
  const { user, loading: authLoading } = useFirebaseUser();
  const uid = user?.uid;
  const ref = useMemo(() => (uid ? settingsRef(uid) : null), [uid]);
  const state = useFirestoreDoc<FirestoreSettings>(ref);
  return { ...state, loading: authLoading || state.loading };
}

/** Today's rates, each day's, the home currency and the one shown. */
export function useCurrencyContext() {
  const { data: settings, loading: settingsLoading } = useSettings();
  const l = useLedgerData();
  const ready = l.status === 'ready' ? l : null;
  const home = ready?.ledger.homeCurrency ?? 'XAF';
  const rates = ready?.rates;
  const shown = settings?.displayCurrency || home;
  const ctx = useMemo(() => currencyContextOf(rates ?? [], home, shown), [rates, home, shown]);
  return { ctx, loading: settingsLoading || l.status === 'loading' };
}
