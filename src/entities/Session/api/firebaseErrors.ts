// Firebase Auth's codes in plain words. Ported from Dreda's
// src/shared/config/firebaseErrors.ts with Dredda's wording.

import { FirebaseError } from 'firebase/app';

const MESSAGES: Record<string, string> = {
  'auth/email-already-in-use': 'An account with that email already exists. Sign in instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/weak-password': 'Use 8 characters or more.',
  'auth/wrong-password': 'That email and password do not match.',
  'auth/user-not-found': 'That email and password do not match.',
  'auth/invalid-credential': 'That email and password do not match.',
  'auth/missing-password': 'Enter your password.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
  'auth/network-request-failed': 'Dredda could not reach the internet. Check your connection and try again.',
  'auth/expired-action-code': 'This link has expired. Ask for a new one.',
  'auth/invalid-action-code': 'This link has already been used or is not complete. Ask for a new one.',
  'auth/requires-recent-login': 'Sign in again, then try once more.',
  // Firestore, after the password was checked.
  unavailable: 'Dredda could not reach the internet. Check your connection and try again.',
  'permission-denied': 'Dredda could not open your records. Sign in again; if it keeps happening, tell us.',
};

export const UNKNOWN_ERROR = 'Something went wrong. Try again.';

export function authErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) return MESSAGES[error.code] ?? UNKNOWN_ERROR;
  // Dredda's own errors (a plain Error) are written in plain words: show them.
  if (error instanceof Error && error.name === 'Error' && error.message) return error.message;
  return UNKNOWN_ERROR;
}

/** For an email that did not go. "Too many tries" would blame the person
 *  for a limit on how often Firebase sends. */
export function sendErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError && error.code === 'auth/too-many-requests') return 'The email could not be sent just now. Wait a few minutes, then send it again.';
  return authErrorMessage(error);
}
