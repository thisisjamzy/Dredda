'use client';

// What Forecast reads: today's wallets, the budgets of this month and the
// next seven, the debts, the investments' expected returns, the usual unplanned spending, and the cushion kept
// in Dreda's settings/planDraft.

import { useMemo, useState } from 'react';
import { basketCadenceOf } from '@/src/core/shared/budget/cadence';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { useFirestoreDoc } from '@/src/core/shared/firestore/hooks';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { FORECAST_MONTHS, forecastRows, returnRows, usualPace, type ForecastInput } from '../model/forecast';
import { balanceOf } from '../model/home';
import { planDraftRef } from './forecastWrites';
import { sampleForecast } from './sampleForecast';
import { SAMPLE_WALLETS } from './sampleHome';
import { useDebts } from './useDebts';
import { useFinance } from './useFinance';
import { useInvestments } from './useInvestments';

export interface ForecastData {
  loading: boolean;
  failed: boolean;
  input: ForecastInput;
  walletName: (id: string | null) => string;
}

export function useForecast(): ForecastData {
  const preview = usePreview();
  const [now] = useState(() => new Date());
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const money = useFinance(useMemo(() => new Date(now.getFullYear(), now.getMonth() - 6, 1), [now]));
  const { debts, loading: debtsLoading, failed: debtsFailed } = useDebts();
  const inv = useInvestments();
  const { data: draft, loading: draftLoading } = useFirestoreDoc<{ cushion?: number | null }>(useMemo(() => (uid ? planDraftRef(uid) : null), [uid]));

  return useMemo((): ForecastData => {
    const current = monthKeyOf(now);
    const names = new Map((preview ? SAMPLE_WALLETS : money.wallets).map((w) => [w.id, w.name]));
    const walletName = (id: string | null) => (id ? (names.get(id) ?? 'A wallet') : '');
    if (preview) {
      const sample = sampleForecast();
      return { loading: false, failed: false, walletName, input: { ...sample, months: sample.months.map((m) => ({ ...m, rows: [...m.rows, ...returnRows(inv.investments, m.month, sample.now)] })) } };
    }
    const failed = money.failed || debtsFailed || inv.failed;
    const loading = !failed && (money.loading || debtsLoading || draftLoading || inv.loading);
    const empty: ForecastInput = { now, spendable: 0, months: [], pace: 0, unplannedSpent: 0, cushion: 0 };
    if (loading || failed) return { loading, failed, input: empty, walletName };

    const onceBaskets = new Set(money.buckets.filter((b) => basketCadenceOf(b) === 'Once').map((b) => b.id));
    const months = Array.from({ length: FORECAST_MONTHS + 2 }, (_, i) => addMonths(current, i)).map((month) => ({ month, rows: [...forecastRows(money.budgetOf(month), debts, now, onceBaskets), ...returnRows(inv.investments, month, now)] }));
    const loose = (month: string) => money.txs.filter((t) => t.kind === 'expense' && !t.basketId && monthKeyOf(t.date) === month).reduce((s, t) => s + t.amount, 0);
    const first = money.txs.filter((t) => !t.borrowed).map((t) => monthKeyOf(t.date)).sort()[0];
    // Whole months only, from the first one with an entry.
    const past = [6, 5, 4, 3, 2, 1].map((n) => addMonths(current, -n)).filter((m) => first && m >= first);
    const unplannedSpent = loose(current);
    // With no cushion set, Dreda's own: a month of must-have expenses.
    const mustHaves = months[1].rows.filter((r) => r.mustHave && (r.lane === 'monthly' || r.lane === 'oneoff')).reduce((s, r) => s + r.amount, 0);
    return { loading, failed, walletName, input: { now, spendable: balanceOf(money.wallets).spendable, months, pace: past.length ? usualPace(past.map(loose)) : unplannedSpent, unplannedSpent, cushion: draft?.cushion ?? mustHaves } };
  }, [preview, now, money, debts, debtsLoading, debtsFailed, draft, draftLoading, inv]);
}
