'use client';

// The 5-digit PIN. Stored where Dreda kept it, users/{uid}/private/pin as
// { pinHash, updatedAt } with a bcrypt hash, so one PIN works in both apps.
// Dreda's old setPin and verifyPin Cloud Functions are not deployed (the
// project is on the Spark plan), and its rules let the owner read and write
// this document, so hashing and checking happen here. The PIN is a quick
// unlock on a device that is already signed in; the password and the rules
// remain the real protection. The hash is cached on the device so the PIN
// works offline.

import bcrypt from 'bcryptjs';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';

export const PIN_LENGTH = 5;
const cacheKey = (uid: string) => `dredda.pinHash.${uid}`;

function pinRef(uid: string) {
  return doc(getFirebaseFirestore(), 'users', uid, 'private', 'pin');
}

function cached(uid: string): string | null {
  try {
    return localStorage.getItem(cacheKey(uid));
  } catch {
    return null;
  }
}

function cache(uid: string, hash: string): void {
  try {
    localStorage.setItem(cacheKey(uid), hash);
  } catch {
    // Private mode: the PIN still works online.
  }
}

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

/** The stored hash: Firestore first (it may have changed on another
 *  device), the device's copy when offline. */
async function storedHash(uid: string): Promise<string | null> {
  try {
    const snap = await getDoc(pinRef(uid));
    const hash = (snap.data()?.pinHash as string | undefined) ?? null;
    if (hash) cache(uid, hash);
    return hash;
  } catch {
    return cached(uid);
  }
}

export async function hasPin(uid: string): Promise<boolean> {
  if (cached(uid)) return true;
  return (await storedHash(uid)) !== null;
}

export async function setPin(uid: string, pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('Enter 5 digits.');
  const pinHash = await bcrypt.hash(pin, 10);
  await setDoc(pinRef(uid), { pinHash, updatedAt: serverTimestamp() });
  cache(uid, pinHash);
}

export async function checkPin(uid: string, pin: string): Promise<boolean> {
  const hash = await storedHash(uid);
  if (!hash) return false;
  return bcrypt.compare(pin, hash);
}
