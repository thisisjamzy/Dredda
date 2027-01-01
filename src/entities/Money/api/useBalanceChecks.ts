'use client';

// Every balance check, newest first, live (Dreda's users/{uid}/reconciliations).

import { useChecks } from '@/src/core/ledger/client';
import { useMemo } from 'react';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { checkSummary, type CheckSummary } from '../model/balanceChecks';
import { SAMPLE_STORED_CHECKS } from './sampleChecks';

export function useBalanceChecks(): { loading: boolean; failed: boolean; checks: CheckSummary[] } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data, loading, error } = useChecks(!uid);
  return useMemo(() => {
    if (preview) return { loading: false, failed: false, checks: SAMPLE_STORED_CHECKS.map(checkSummary) };
    return {
      loading: preview === null || !uid || loading,
      failed: Boolean(error),
      checks: data.map((c) =>
        checkSummary({ id: c.id, performedAt: c.performedAt.toDate(), reportedBalances: c.reportedBalances ?? {}, ledgerBalancesAtTime: c.ledgerBalancesAtTime ?? {}, adjustments: c.adjustments }),
      ),
    };
  }, [preview, uid, data, loading, error]);
}
