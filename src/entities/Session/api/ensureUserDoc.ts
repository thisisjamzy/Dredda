'use client';

// Creates users/{uid} the first time, with the person's settings and an
// empty ledger of their own, and only notes the sign in after that.
// Firestore's rules need users/{uid} to exist before anything else is read
// or written, so this is awaited before the app opens.

import { getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { createLedger } from '@/src/core/ledger/store';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { settingsRef, userRef } from '@/src/core/shared/firestore/refs';

const HOME = 'XAF';

export async function ensureUserDoc(user: User): Promise<{ isNewAccount: boolean }> {
  const ref = userRef(user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    // Someone with older records and no ledger is moved by the app once it opens (LedgerGate).
    await updateDoc(ref, { lastLoginAt: serverTimestamp() });
    return { isNewAccount: false };
  }

  const name = user.displayName ?? '';
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Douala';
  const ledgerName = name ? `${name}'s ledger` : 'My ledger';
  await setDoc(ref, { email: user.email ?? '', name, archived: false, createdAt: serverTimestamp(), lastLoginAt: serverTimestamp() });
  await setDoc(settingsRef(user.uid), { defaultCurrency: HOME, displayCurrency: HOME, timezone: timeZone, householdName: ledgerName });
  await createLedger(getFirebaseFirestore(), user.uid, { id: crypto.randomUUID(), name: ledgerName, ownerName: name || 'Me', homeCurrency: HOME, timeZone });
  return { isNewAccount: true };
}
