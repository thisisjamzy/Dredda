'use client';

// Preferences in Dreda's settings/preferences (each field optional, the
// defaults filled in on read) and the cushion in Dreda's settings/planDraft,
// which Forecast reads.

import { useEffect, useMemo } from 'react';
import { doc, setDoc, type DocumentReference } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { useFirestoreDoc } from '@/src/core/shared/firestore/hooks';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { useHiddenAmounts } from '../model/hiddenAmounts';
import { planDraftRef, saveCushion } from './forecastWrites';

interface StoredPreferences {
  hideAmounts?: boolean;
}

const preferencesRef = (uid: string) => doc(getFirebaseFirestore(), 'users', uid, 'settings', 'preferences') as DocumentReference<StoredPreferences>;

export interface PreferencesData {
  loading: boolean;
  hideAmounts: boolean;
  /** null: a month of must-have spending, as Forecast does. */
  cushion: number | null;
}

export function usePreferences(): PreferencesData {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const prefs = useFirestoreDoc<StoredPreferences>(useMemo(() => (uid ? preferencesRef(uid) : null), [uid]));
  const draft = useFirestoreDoc<{ cushion?: number | null }>(useMemo(() => (uid ? planDraftRef(uid) : null), [uid]));
  if (preview) return { loading: false, hideAmounts: false, cushion: 100000 };
  return { loading: preview === null || !uid || prefs.loading || draft.loading, hideAmounts: prefs.data?.hideAmounts ?? false, cushion: draft.data?.cushion ?? null };
}

export async function savePreferences(uid: string, p: { hideAmounts: boolean; cushion: number | null }): Promise<void> {
  await setDoc(preferencesRef(uid), { hideAmounts: p.hideAmounts }, { merge: true });
  await saveCushion(uid, p.cushion);
}

const OPENED = 'dredda.opened';

/** "Hide amounts when Dredda opens": once each time the app is opened. */
export function useHideOnOpen(): void {
  const { loading, hideAmounts } = usePreferences();
  const [, setHidden] = useHiddenAmounts();
  useEffect(() => {
    if (loading) return;
    try {
      if (sessionStorage.getItem(OPENED)) return;
      sessionStorage.setItem(OPENED, '1');
    } catch {
      return;
    }
    if (hideAmounts) setHidden(true);
  }, [loading, hideAmounts, setHidden]);
}
