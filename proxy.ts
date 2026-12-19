// Redirects only, from a plain cookie the browser sets after sign in (as in
// Dreda). It is not a security check: Firestore's rules are, and
// SessionGate checks the real Firebase session in the browser.

import { NextResponse, type NextRequest } from 'next/server';
import { SIGNED_IN_COOKIE } from '@/src/entities/Session/model/nextStep';

/** Pages anyone can open. */
const PUBLIC = new Set(['/', '/privacy', '/terms', '/contact', '/~offline']);
/** For signed-out visitors; a signed-in one goes on to the app. */
const SIGNED_OUT_ONLY = new Set(['/welcome', '/sign-in', '/sign-up', '/forgot-password']);
/** Steps between sign in and the app; the browser decides who may stay. */
const STEPS = new Set(['/confirm-email', '/create-pin', '/unlock', '/forgot-pin', '/locked', '/reset-password']);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC.has(pathname) || STEPS.has(pathname)) return NextResponse.next();
  // Development only: ?preview shows a page with the design's sample data.
  if (process.env.NODE_ENV === 'development' && request.nextUrl.searchParams.has('preview')) return NextResponse.next();

  const signedIn = request.cookies.has(SIGNED_IN_COOKIE);
  if (SIGNED_OUT_ONLY.has(pathname)) {
    return signedIn ? NextResponse.redirect(new URL('/home', request.url)) : NextResponse.next();
  }
  return signedIn ? NextResponse.next() : NextResponse.redirect(new URL('/welcome', request.url));
}

export const config = {
  // Everything but API routes, Next's own files and files with an extension.
  matcher: ['/((?!api|_next/static|_next/image|.*\\..*).*)'],
};
