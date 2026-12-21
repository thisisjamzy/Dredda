'use client';

// What this device remembers about the session. None of it is a security
// boundary: Firestore's rules are. These only decide which screen to show.
//   signed-in cookie  read by proxy.ts to skip the welcome pages
//   unlocked          this tab's session has passed the PIN or password;
//                     kept in sessionStorage, so a fresh launch asks again
//   PIN tries         wrong PINs in a row on this device

import { SIGNED_IN_COOKIE } from './nextStep';

export { SIGNED_IN_COOKIE };
const UNLOCKED_KEY = 'dredda.unlocked';
const triesKey = (uid: string) => `dredda.pinTries.${uid}`;
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function markSignedIn(): void {
  document.cookie = `${SIGNED_IN_COOKIE}=1; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax`;
}

export function clearSignedIn(): void {
  document.cookie = `${SIGNED_IN_COOKIE}=; path=/; max-age=0`;
  safe(() => sessionStorage.removeItem(UNLOCKED_KEY), undefined);
}

export function markUnlocked(uid: string): void {
  safe(() => sessionStorage.setItem(UNLOCKED_KEY, uid), undefined);
  resetPinTries(uid);
}

/** Ends this tab's unlock, so the PIN is asked for again. */
export function clearUnlocked(): void {
  safe(() => sessionStorage.removeItem(UNLOCKED_KEY), undefined);
}

export function isUnlocked(uid: string): boolean {
  return safe(() => sessionStorage.getItem(UNLOCKED_KEY) === uid, false);
}

export function pinTries(uid: string): number {
  return safe(() => Number(localStorage.getItem(triesKey(uid)) ?? 0) || 0, 0);
}

export function addPinTry(uid: string): number {
  const next = pinTries(uid) + 1;
  safe(() => localStorage.setItem(triesKey(uid), String(next)), undefined);
  return next;
}

export function resetPinTries(uid: string): void {
  safe(() => localStorage.removeItem(triesKey(uid)), undefined);
}
