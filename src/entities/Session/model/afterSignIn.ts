'use client';

import { sendEmailVerification, type User } from 'firebase/auth';
import { ensureUserDoc } from '../api/ensureUserDoc';
import { hasPin } from '../api/pin';
import { hasAvatar } from '../api/profile';
import { sendErrorMessage } from '../api/firebaseErrors';
import { canReturnHere } from '../api/returnLink';
import { EMAIL_CODES_ON } from './emailCode';
import { markSignedIn, markUnlocked } from './sessionFlags';

export type ConfirmWay = 'code' | 'link';
// In localStorage, so a second tab knows an email has just gone.
const WAY_KEY = 'dredda-confirm-way';
/** Signing in again within this time does not send another email; the
 *  page's own "Send it again" still can. */
const STILL_FRESH_MS = 10 * 60 * 1000;

/** The last try to send a code or link from this browser. `problem` says
 *  in plain words why it did not go. */
export type ConfirmTry = { uid: string; way: ConfirmWay; sentAt: number; problem?: string };

/** How this account was last asked to confirm from this browser. */
export function confirmWay(uid: string): ConfirmTry | null {
  try {
    const raw = window.localStorage.getItem(WAY_KEY);
    const last = raw ? (JSON.parse(raw) as ConfirmTry) : null;
    return last?.uid === uid ? last : null;
  } catch {
    return null;
  }
}

function rememberTry(uid: string, way: ConfirmWay, problem?: string) {
  try {
    window.localStorage.setItem(WAY_KEY, JSON.stringify({ uid, way, sentAt: Date.now(), problem } satisfies ConfirmTry));
  } catch {
    // Private windows may refuse storage; the page then offers to send again.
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

/** Sends Firebase's confirm-your-email link, once. Firebase limits how
 *  often it sends, so this never tries a second time by itself: whether
 *  the email can lead back to /confirm-email is found out beforehand. */
export async function sendConfirmLink(user: User): Promise<void> {
  const back = await canReturnHere();
  await sendEmailVerification(user, back ? { url: `${window.location.origin}/confirm-email` } : undefined);
  rememberTry(user.uid, 'link');
}

/** Sends a code where the server can, else the link. */
async function sendConfirmEmail(user: User): Promise<void> {
  const asked = await requestEmailCode(user);
  if (asked.way === 'link') return sendConfirmLink(user);
  if ('error' in asked) throw new Error(asked.error);
  rememberTry(user.uid, 'code');
}

/** After Create account or sign in: asks for the email to be confirmed and
 *  says where to go. The account exists by now, so an email that does not
 *  go never stops the person here: /confirm-email says so and can send it
 *  again. One sent in the last ten minutes is not
 *  sent twice. */
export async function startConfirming(user: User): Promise<'/confirm-email'> {
  const last = confirmWay(user.uid);
  if (last && !last.problem && Date.now() - last.sentAt < STILL_FRESH_MS) return '/confirm-email';
  try {
    await sendConfirmEmail(user);
  } catch (err) {
    console.warn('The confirm email did not go:', err);
    rememberTry(user.uid, EMAIL_CODES_ON ? 'code' : 'link', sendErrorMessage(err));
  }
  return '/confirm-email';
}

/** Where to go after the password was checked (sign in, forgot PIN, too
 *  many tries). The password unlocks this session, so no PIN is asked. */
export async function afterPassword(user: User): Promise<string> {
  markSignedIn();
  if (!user.emailVerified) return startConfirming(user);
  await ensureUserDoc(user);
  markUnlocked(user.uid);
  if (!(await hasAvatar(user.uid).catch(() => true))) return '/pick-avatar?from=sign-in';
  return (await hasPin(user.uid)) ? '/home' : '/create-pin?from=sign-in';
}
