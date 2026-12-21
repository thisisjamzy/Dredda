'use client';

// Locked after time away (handover section 3): when Dredda has been in the
// background for a while, it asks for the PIN again. The time is a setting
// for each device, like the PIN tries, so it lives in localStorage. When
// Dredda went to the background, and where to go back to after the PIN, are
// kept for this tab only.

export const LOCK_CHOICES = [1, 5, 15, 30, 60] as const;
export type LockMinutes = (typeof LOCK_CHOICES)[number];
export const DEFAULT_LOCK_MINUTES: LockMinutes = 5;

const minutesKey = (uid: string) => `dredda.lockAfter.${uid}`;
const AWAY_KEY = 'dredda.awaySince';
const RETURN_KEY = 'dredda.returnTo';

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function lockWords(m: number): string {
  return m === 60 ? '1 hour' : m === 1 ? '1 minute' : `${m} minutes`;
}

export function isLockMinutes(n: number): n is LockMinutes {
  return (LOCK_CHOICES as readonly number[]).includes(n);
}

export function lockMinutes(uid: string): LockMinutes {
  const n = safe(() => Number(localStorage.getItem(minutesKey(uid))), 0);
  return isLockMinutes(n) ? n : DEFAULT_LOCK_MINUTES;
}

export function setLockMinutes(uid: string, m: LockMinutes): void {
  safe(() => localStorage.setItem(minutesKey(uid), String(m)), undefined);
}

/** Pure, tested: has Dredda been away long enough to lock? */
export function lockDue(awaySince: number | null, now: number, minutes: number): boolean {
  return awaySince !== null && now - awaySince >= minutes * 60_000;
}

export function markAway(now: number): void {
  safe(() => sessionStorage.setItem(AWAY_KEY, String(now)), undefined);
}

export function awaySince(): number | null {
  const n = safe(() => Number(sessionStorage.getItem(AWAY_KEY)), 0);
  return n > 0 ? n : null;
}

export function clearAway(): void {
  safe(() => sessionStorage.removeItem(AWAY_KEY), undefined);
}

/** Only paths inside the app, so a link cannot send anyone elsewhere. */
export function rememberReturn(path: string): void {
  if (!path.startsWith('/') || path.startsWith('//')) return;
  safe(() => sessionStorage.setItem(RETURN_KEY, path), undefined);
}

export function takeReturn(): string | null {
  const path = safe(() => sessionStorage.getItem(RETURN_KEY), null);
  safe(() => sessionStorage.removeItem(RETURN_KEY), undefined);
  return path && path.startsWith('/') && !path.startsWith('//') ? path : null;
}
