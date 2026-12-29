'use client';

// The Debt repayments basket's stored copies against the debts' own plans
// (issue 32): what the budget now reads differently, and the old copies
// that can go.

import { useMemo } from 'react';
import { query } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { bucketLineItemsRef, debtsRef } from '@/src/core/shared/firestore/refs';
import { debtPlanCheck, type PlanCheck } from '@/src/core/shared/firestore/debtPlanItems';
import { REPAYMENTS_BASKET_ID } from '@/src/core/shared/firestore/debtSchedule';
import type { FirestoreBucketLineItem, FirestoreDebt } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';

const EMPTY: PlanCheck = { stale: [], changed: [], added: [] };

export function useDebtPlanCheck(): { check: PlanCheck; loading: boolean } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const stored = useFirestoreCollection<FirestoreBucketLineItem>(useMemo(() => (uid ? query(bucketLineItemsRef(uid, REPAYMENTS_BASKET_ID)) : null), [uid]));
  const debts = useFirestoreCollection<FirestoreDebt>(useMemo(() => (uid ? query(debtsRef(uid)) : null), [uid]));
  return useMemo(() => {
    if (!uid) return { check: EMPTY, loading: preview === null };
    const live = stored.data.filter((i) => i.visibility !== 'deleted') as (FirestoreBucketLineItem & { id: string })[];
    return { check: debtPlanCheck(live, debts.data, new Date()), loading: stored.loading || debts.loading };
  }, [uid, preview, stored.data, stored.loading, debts.data, debts.loading]);
}
