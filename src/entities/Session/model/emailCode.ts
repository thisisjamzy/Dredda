// The 5-digit email code (build brief A1): how long it works, how many
// wrong tries it takes, and how soon a new one can be sent. Pure, so the
// server routes and the page share it; tested in test/sessionEmailCode.test.ts.

/** Off until Dredda has a server to send email from: confirming an email
 *  is always the link Firebase sends, the routes answer 503, and the code
 *  page never shows. Turn on to bring the 5-digit code back as built. */
export const EMAIL_CODES_ON = false;

export const CODE_LENGTH = 5;
export const CODE_LIFE_MS = 10 * 60 * 1000;
export const MAX_CODE_TRIES = 3;
export const RESEND_AFTER_MS = 45 * 1000;
export const RESEND_AFTER_S = RESEND_AFTER_MS / 1000;

/** What `emailCodes/{uid}` holds. Times in milliseconds. */
export interface EmailCodeDoc {
  hash: string;
  expiresAt: number;
  tries: number;
  sentAt: number;
}

/** Five digits from a number in [0, 1), leading zeros kept. */
export function makeCode(random: number): string {
  return String(Math.floor(random * 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
}

export function newCodeDoc(hash: string, now: number): EmailCodeDoc {
  return { hash, expiresAt: now + CODE_LIFE_MS, tries: 0, sentAt: now };
}

/** A code is dead once it has run out of time or of tries. */
export function isDead(doc: EmailCodeDoc, now: number): boolean {
  return now >= doc.expiresAt || doc.tries >= MAX_CODE_TRIES;
}

/** Seconds until a new code may be sent; 0 when it may be sent now. */
export function resendWait(doc: EmailCodeDoc | null, now: number): number {
  if (!doc) return 0;
  return Math.max(0, Math.ceil((doc.sentAt + RESEND_AFTER_MS - now) / 1000));
}

export type CodeCheck = { result: 'right' } | { result: 'wrong'; doc: EmailCodeDoc } | { result: 'dead' };

/** Checks a typed code (already hashed) against the stored one. A wrong
 *  code costs a try; the third wrong try kills it. */
export function checkCode(doc: EmailCodeDoc | null, hash: string, now: number): CodeCheck {
  if (!doc || isDead(doc, now)) return { result: 'dead' };
  if (hash === doc.hash) return { result: 'right' };
  const next = { ...doc, tries: doc.tries + 1 };
  return isDead(next, now) ? { result: 'dead' } : { result: 'wrong', doc: next };
}

/** Only five digits count as a code. */
export const isCode = (s: string) => new RegExp(`^\\d{${CODE_LENGTH}}$`).test(s);

/** Digits pulled from pasted text, at most five. */
export const digitsOf = (s: string) => s.replace(/\D/g, '').slice(0, CODE_LENGTH);

export const WRONG_CODE = 'That code is not right. Check it and try again.';
export const DEAD_CODE = 'This code has expired.';
