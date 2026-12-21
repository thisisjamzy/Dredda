// Where a visitor has to go before they can use the app. Pure, tested in
// test/sessionNextStep.test.ts. Order matters: an account must confirm its
// email, then pick an avatar, before it makes a PIN (handover section 7;
// build brief A2), and five wrong PINs
// send it back to the password.

export type SessionFacts = {
  signedIn: boolean;
  emailVerified: boolean;
  /** Chosen on Pick your avatar (or in Profile). */
  hasAvatar: boolean;
  hasPin: boolean;
  unlocked: boolean;
  pinTries: number;
  /** A new account that has not yet seen or skipped the first start (build brief D1). */
  firstStart?: boolean;
};

export const MAX_PIN_TRIES = 5;

export type Step = '/welcome' | '/confirm-email' | '/pick-avatar' | '/create-pin' | '/locked' | '/unlock' | '/start/tour/1' | null;

export function nextStep(f: SessionFacts): Step {
  if (!f.signedIn) return '/welcome';
  if (!f.emailVerified) return '/confirm-email';
  if (!f.hasAvatar) return '/pick-avatar';
  if (!f.hasPin) return '/create-pin';
  if (f.unlocked) return f.firstStart ? '/start/tour/1' : null;
  if (f.pinTries >= MAX_PIN_TRIES) return '/locked';
  return '/unlock';
}

export function triesLeft(tries: number): number {
  return Math.max(0, MAX_PIN_TRIES - tries);
}

/** First word of the account's name, for "Good morning, Ama" and "Not Ama?". */
export function firstName(displayName: string | null | undefined): string {
  return (displayName ?? '').trim().split(/\s+/)[0] ?? '';
}

/** "Use 8 characters or more." */
export const MIN_PASSWORD = 8;

/** Set in the browser after sign in; proxy.ts reads it to skip the
 *  welcome pages. A hint for redirects only, never a security check. */
export const SIGNED_IN_COOKIE = 'dredda-signed-in';
