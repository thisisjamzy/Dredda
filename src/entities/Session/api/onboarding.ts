'use client';

// First start's progress, users/{uid}/settings/onboarding (build brief D1),
// and the account's creation date it is compared with.

import { getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { onboardingRef, userRef } from '@/src/core/shared/firestore/refs';
import type { Onboarding } from '../model/firstStart';

type Stamp = { toDate(): Date } | null | undefined;
const dateOf = (v: Stamp) => (v && typeof v.toDate === 'function' ? v.toDate() : null);

export async function readOnboarding(uid: string): Promise<Onboarding | null> {
  const snap = await getDoc(onboardingRef(uid));
  if (!snap.exists()) return null;
  const d = snap.data();
  return { tourDoneAt: dateOf(d.tourDoneAt), tourSkippedAt: dateOf(d.tourSkippedAt), categoriesDoneAt: dateOf(d.categoriesDoneAt), checkInSeenAt: dateOf(d.checkInSeenAt) };
}

/** When users/{uid} was made; null when it cannot be read. */
export async function accountCreatedAt(uid: string): Promise<Date | null> {
  const snap = await getDoc(userRef(uid));
  return dateOf(snap.data()?.createdAt as Stamp);
}

/** Marks a step done (or skipped) now. */
export async function markOnboarding(uid: string, step: keyof Onboarding): Promise<void> {
  await setDoc(onboardingRef(uid), { [step]: serverTimestamp() }, { merge: true });
}
