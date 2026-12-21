'use client';

// Feature requests in Firestore (build brief D3).

import { useMemo, useSyncExternalStore } from 'react';
import { addDoc, query, serverTimestamp } from 'firebase/firestore';
import { featureRequestsRef } from '@/src/core/shared/firestore/refs';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { requestInput, newestFirst, type FeatureRequest, type RequestDraft } from '../model/featureRequest';

export async function sendFeatureRequest(uid: string, d: RequestDraft): Promise<string> {
  const ref = await addDoc(featureRequestsRef(uid), { ...requestInput(d), createdAt: serverTimestamp() });
  return ref.id;
}

const SAMPLE: FeatureRequest[] = [
  { id: 's1', title: 'Pay bills from the app', wish: '', today: '', area: 'Baskets', mayContact: true, status: 'planned', createdAt: new Date(2026, 11, 2) },
  { id: 's2', title: 'Dark mode', wish: '', today: '', area: null, mayContact: false, status: 'built', createdAt: new Date(2026, 10, 14) },
];

// The preview keeps what is sent for this visit only.
let sent: FeatureRequest[] = [];
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
export function keepPreviewRequest(d: RequestDraft, now: Date): void {
  sent = [...sent, { ...requestInput(d), id: `p${sent.length}`, createdAt: now }];
  listeners.forEach((l) => l());
}

type Row = { id: string; title: string; wish: string; today: string; area: string | null; mayContact: boolean; status: FeatureRequest['status']; createdAt?: { toDate(): Date } | null };

export function useFeatureRequests(): { loading: boolean; rows: FeatureRequest[] } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data, loading } = useFirestoreCollection<Row>(useMemo(() => (uid ? query(featureRequestsRef(uid)) : null), [uid]));
  const kept = useSyncExternalStore(subscribe, () => sent, () => sent);
  const rows = useMemo(
    () => newestFirst(preview ? [...SAMPLE, ...kept] : data.map((r) => ({ ...r, createdAt: r.createdAt?.toDate() ?? new Date() }))),
    [preview, kept, data],
  );
  return { loading: preview === null || (!preview && loading), rows };
}
