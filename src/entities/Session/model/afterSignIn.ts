'use client';

import { sendEmailVerification, type User } from 'firebase/auth';
import { ensureUserDoc } from '../api/ensureUserDoc';
import { hasPin } from '../api/pin';
import { hasAvatar } from '../api/profile';
import { EMAIL_CODES_ON } from './emailCode';
import { markSignedIn, markUnlocked } from './sessionFlags';

export type ConfirmWay = 'code' | 'link';
const WAY_KEY = 'dredda-confirm-way';

/** How this browser was last asked to confirm: a code, or the link. */
export function confirmWay(): { way: ConfirmWay; sentAt: number } | null {
  try {
    const raw = window.sessionStorage.getItem(WAY_KEY);
    return raw ? (JSON.parse(raw) as { way: ConfirmWay; sentAt: number }) : null;
  } catch {
    return null;
  }
}

function rememberWay(way: ConfirmWay) {
  try {
    window.sessionStorage.setItem(WAY_KEY, JSON.stringify({ way, sentAt: Date.now() }));
  } catch {
    // Private windows may refuse storage; the page asks the server instead.
  }
}

/** Asks the server for a 5-digit code (build brief A1). Says 'link' when
 *  this server cannot send codes, so the caller sends the link instead. */
export async function requestEmailCode(user: User): Promise<{ way: 'code'; wait: number } | { way: 'link' } | { way: 'code'; error: string }> {
  if (!EMAIL_CODES_ON) return { way: 'link' };
  let res: Response;
  try {
    res = await fetch('/api/email-code/send', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
  } catch {
    return { way: 'link' };
  }
  // 503: this server sends no codes. 404 or any 5xx: the code route is
  // missing or broken, so the link is the way that still works.
  if (res.status === 503 || res.status === 404 || res.status >= 500) return { way: 'link' };
  const body = (await res.json().catch(() => ({}))) as { wait?: number; error?: string };
  if (res.ok) return { way: 'code', wait: 0 };
  if (res.status === 429) return { way: 'code', wait: body.wait ?? 0 };
  return { way: 'code', error: body.error ?? 'The code did not go. Try again in a moment.' };
}

/** Sends the confirm-your-email link, coming back to /confirm-email. */
async function sendLink(user: User): Promise<void> {
  try {
    await sendEmailVerification(user, { url: `${window.location.origin}/confirm-email` });
  } catch {
    // A domain Firebase does not list yet refuses the return link: send the
    // plain email instead.
    await sendEmailVerification(user);
  }
}

/** Sends a code where the server can, else the link. */
export async function sendConfirmEmail(user: User): Promise<ConfirmWay> {
  const asked = await requestEmailCode(user);
  if (asked.way === 'code') {
    if ('error' in asked) throw new Error(asked.error);
    rememberWay('code');
    return 'code';
  }
  await sendLink(user);
  rememberWay('link');
  return 'link';
}

/** Sends the link only: the fallback, and "Send it again" on the link page. */
export async function sendConfirmLink(user: User): Promise<void> {
  await sendLink(user);
  rememberWay('link');
}

/** Where to go after the password was checked (sign in, forgot PIN, too
 *  many tries). The password unlocks this session, so no PIN is asked. */
export async function afterPassword(user: User): Promise<string> {
  markSignedIn();
  if (!user.emailVerified) {
    await sendConfirmEmail(user);
    return '/confirm-email';
  }
  await ensureUserDoc(user);
  markUnlocked(user.uid);
  if (!(await hasAvatar(user.uid).catch(() => true))) return '/pick-avatar?from=sign-in';
  return (await hasPin(user.uid)) ? '/home' : '/create-pin?from=sign-in';
}
