'use client';

// Every balance check, newest first, live (Dreda's users/{uid}/reconciliations).

import { useMemo } from 'react';
import { limit, orderBy, query } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { reconciliationsRef } from '@/src/core/shared/firestore/refs';
import type { FirestoreReconciliation } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { checkSummary, type CheckSummary } from '../model/balanceChecks';
import { SAMPLE_STORED_CHECKS } from './sampleChecks';

export function useBalanceChecks(): { loading: boolean; failed: boolean; checks: CheckSummary[] } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data, loading, error } = useFirestoreCollection<FirestoreReconciliation>(useMemo(() => (uid ? query(reconciliationsRef(uid), orderBy('performedAt', 'desc'), limit(100)) : null), [uid]));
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
