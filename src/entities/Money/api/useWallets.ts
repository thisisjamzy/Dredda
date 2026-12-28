'use client';

// The Wallets page, read live from the same Firestore data as Dreda: every
// open wallet, where the money sits, and the money to move for this month's
// bills. Two fields are Dredda's own and Dreda leaves them alone: `use`
// (what the wallet is for) and `cardTone` (the card's colour).

import { useMemo, useState } from 'react';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import type { FirestoreAccount } from '@/src/core/shared/firestore/types';
import { useMonthBudget } from '@/src/core/shared/hooks/useMonthBudget';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { usePreview } from '@/src/shared/lib/usePreview';
import { moneyToMove, paymentsLeft, type HomeItem, type HomeWallet } from '../model/home';
import { abbreviate, customColourOf, orderCards, splitOf, toneOf, type WalletView } from '../model/wallets';
import { SAMPLE_ITEMS } from './sampleHome';
import { SAMPLE_WALLET_VIEWS } from './sampleWallets';
import { toHomeItem } from './useHome';

/** Dredda's own optional fields on a Dreda account. */
export type DreddaAccount = FirestoreAccount & { use?: string | null; cardTone?: string | null };

export function walletViewOf(a: DreddaAccount, ctx: CurrencyContext): WalletView {
  return {
    id: a.id,
    name: a.name,
    shortName: a.shortName || abbreviate(a.name),
    type: a.type,
    use: a.use ?? null,
    balance: toDisplay(ctx, a.currentBalance, a.currency),
    locked: toDisplay(ctx, a.lockedAmount ?? 0, a.currency),
    blocked: Boolean(a.notSpendable || a.frozen),
    frozen: Boolean(a.frozen),
    tone: toneOf(a.type, a.cardTone),
    colour: customColourOf(a.cardTone),
    startingBalance: toDisplay(ctx, a.startingBalance ?? 0, a.currency),
    createdAt: a.createdAt?.toDate?.() ?? null,
  };
}

const asHomeWallet = (w: WalletView): HomeWallet => ({
  id: w.id,
  name: w.name,
  type: w.type,
  tone: w.tone,
  colour: w.colour,
  balance: w.balance,
  locked: w.locked,
  frozen: w.frozen,
  notSpendable: w.blocked,
});

export interface WalletsData {
  loading: boolean;
  now: Date;
  wallets: WalletView[];
  /** The raw accounts, for writes that need a wallet's own currency. */
  accounts: DreddaAccount[];
  items: HomeItem[];
  ctx: CurrencyContext | null;
}

export function useWallets() {
  const preview = usePreview();
  const [today] = useState(() => new Date());
  // The preview is the design's sample day; preview is only known after the first render.
  const now = useMemo(() => (preview ? new Date(2026, 11, 15, 10, 0) : today), [preview, today]);
  const cur = useMonthBudget(monthKeyOf(now));

  const data = useMemo((): WalletsData => {
    if (preview) return { loading: false, now, wallets: SAMPLE_WALLET_VIEWS, accounts: [], items: SAMPLE_ITEMS, ctx: null };
    const accounts = (cur.accounts as DreddaAccount[]).filter((a) => !a.archived && !a.isSystemWallet);
    return {
      loading: cur.loading,
      now,
      wallets: orderCards(accounts.map((a) => walletViewOf(a, cur.ctx))),
      accounts,
      items: cur.budget.items.map(toHomeItem),
      ctx: cur.ctx,
    };
  }, [preview, now, cur.accounts, cur.ctx, cur.loading, cur.budget.items]);

  return useMemo(() => {
    const payments = paymentsLeft(data.items);
    return {
      ...data,
      split: splitOf(data.wallets),
      move: moneyToMove(data.wallets.map(asHomeWallet), payments),
      payments,
    };
  }, [data]);
}
