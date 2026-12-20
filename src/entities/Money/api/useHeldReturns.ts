'use client';

// Returns from investments still sitting in one wallet, by investment.

import { useMemo } from 'react';
import { usePreview } from '@/src/shared/lib/usePreview';
import { signedFor } from '../model/walletDetail';
import { returnsHeld } from '../model/walletParts';
import { SAMPLE_HELD } from './sampleInvestments';
import { useLedgerLookups } from './useLedger';
import { useWalletActivity } from './useWallet';
import { useWallets } from './useWallets';

const NO_ITEMS: [] = [];

export function useHeldReturns(walletId: string): { held: Map<string, number>; loading: boolean } {
  const preview = usePreview();
  const { wallets, loading } = useWallets();
  const { names } = useLedgerLookups();
  const activity = useWalletActivity(walletId, names, NO_ITEMS);
  const wallet = wallets.find((w) => w.id === walletId);
  return useMemo(() => {
    if (preview) return { held: new Map(SAMPLE_HELD[walletId] ?? []), loading: false };
    if (!wallet) return { held: new Map(), loading };
    const flows = activity.rows.map((r) => ({ date: r.date, amount: signedFor(r, walletId), investment: r.investment }));
    return { held: returnsHeld(flows, wallet.balance, wallet.locked), loading: loading || activity.loading };
  }, [preview, walletId, wallet, loading, activity.rows, activity.loading]);
}
