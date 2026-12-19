'use client';

// Ported from Dreda's src/shared/firestore/ensureUserDoc.ts, unchanged in
// what it writes, so an account works the same in both apps. Creates
// users/{uid} the first time (with default settings, exchange rates and
// the Unjustified wallet), and only bumps lastLoginAt after that.
// Firestore's rules need users/{uid} to exist before anything else is read
// or written, so this is awaited before the app opens.

import { getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { exchangeRateRef, settingsRef, unjustifiedWalletRef, userRef } from '@/src/core/shared/firestore/refs';

const DEFAULT_EXCHANGE_RATES: Record<string, { rateToBase: number; notes: string }> = {
  XAF: { rateToBase: 1, notes: 'base currency' },
  EUR: { rateToBase: 655.957, notes: 'fixed peg' },
  USD: { rateToBase: 605, notes: 'approximate, update periodically' },
  GBP: { rateToBase: 765, notes: 'approximate, update periodically' },
};

/** From Dreda's unaccountedBalance.ts: the one household-wide Unjustified
 *  wallet. Safe to call repeatedly. */
async function ensureUnjustifiedWallet(uid: string, defaultCurrency: string): Promise<void> {
  const ref = unjustifiedWalletRef(uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;
  await setDoc(ref, {
    name: 'Unjustified',
    type: 'System',
    currency: defaultCurrency,
    startingBalance: 0,
    currentBalance: 0,
    notes:
      'Tracks the gap between what the ledger records and what a reconciliation check reports as real, see Settings > Reconciliation. Not a real spendable account.',
    archived: false,
    isSystemWallet: true,
    systemType: 'unjustified',
  });
}

export async function ensureUserDoc(user: User): Promise<{ isNewAccount: boolean }> {
  const ref = userRef(user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, { lastLoginAt: serverTimestamp() });
    await ensureUnjustifiedWallet(user.uid, 'XAF');
    return { isNewAccount: false };
  }

  await setDoc(ref, {
    email: user.email ?? '',
    name: user.displayName ?? '',
    archived: false,
    createdAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
  });

  await setDoc(settingsRef(user.uid), {
    defaultCurrency: 'XAF',
    displayCurrency: 'XAF',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    householdName: user.displayName ? `${user.displayName}'s ledger` : 'My ledger',
  });

  await Promise.all(
    Object.entries(DEFAULT_EXCHANGE_RATES).map(([code, { rateToBase, notes }]) =>
      setDoc(exchangeRateRef(user.uid, code), { rateToBase, notes, updatedAt: serverTimestamp() }),
    ),
  );

  await ensureUnjustifiedWallet(user.uid, 'XAF');
  return { isNewAccount: true };
}
