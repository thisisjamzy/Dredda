'use client';

import { sendEmailVerification, type User } from 'firebase/auth';
import { ensureUserDoc } from '../api/ensureUserDoc';
import { hasPin } from '../api/pin';
import { markSignedIn, markUnlocked } from './sessionFlags';

/** Sends the confirm-your-email link, coming back to /confirm-email. */
export async function sendConfirmEmail(user: User): Promise<void> {
  try {
    await sendEmailVerification(user, { url: `${window.location.origin}/confirm-email` });
  } catch {
    // A domain Firebase does not list yet refuses the return link: send the
    // plain email instead.
    await sendEmailVerification(user);
  }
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
  return (await hasPin(user.uid)) ? '/home' : '/create-pin';
}
