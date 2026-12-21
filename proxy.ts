// Redirects only, from a plain cookie the browser sets after sign in (as in
// Dreda). It is not a security check: Firestore's rules are, and
// SessionGate checks the real Firebase session in the browser.

import { NextResponse, type NextRequest } from 'next/server';
import { SIGNED_IN_COOKIE } from '@/src/entities/Session/model/nextStep';
import { PREVIEW_COOKIE, previewAsked } from '@/src/shared/lib/preview';

/** Pages anyone can open. */
const PUBLIC = new Set(['/', '/privacy', '/terms', '/about', '/careers', '/contact', '/~offline']);
/** For signed-out visitors; a signed-in one goes on to the app. */
const SIGNED_OUT_ONLY = new Set(['/welcome', '/sign-in', '/sign-up', '/forgot-password']);
/** Steps between sign in and the app; the browser decides who may stay. */
const STEPS = new Set(['/confirm-email', '/pick-avatar', '/create-pin', '/unlock', '/forgot-pin', '/locked', '/reset-password']);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC.has(pathname) || STEPS.has(pathname)) return NextResponse.next();
  const sample = process.env.NODE_ENV === 'development' ? sampleMode(request) : null;
  if (sample) return sample;

  const signedIn = request.cookies.has(SIGNED_IN_COOKIE);
  if (SIGNED_OUT_ONLY.has(pathname)) {
    return signedIn ? NextResponse.redirect(new URL('/home', request.url)) : NextResponse.next();
  }
  return signedIn ? NextResponse.next() : NextResponse.redirect(new URL('/welcome', request.url));
}

/** Development only: ?preview shows the design's sample data and stays on
 *  from page to page, until ?preview=off or the sign in pages. */
function sampleMode(request: NextRequest): NextResponse | null {
  const { pathname, searchParams } = request.nextUrl;
  const asked = previewAsked(searchParams);
  const on = request.cookies.has(PREVIEW_COOKIE);
  if (asked === false) {
    const url = request.nextUrl.clone();
    url.searchParams.delete('preview');
    const response = NextResponse.redirect(url);
    response.cookies.delete(PREVIEW_COOKIE);
    return response;
  }
  if (SIGNED_OUT_ONLY.has(pathname)) {
    if (asked) return NextResponse.next();
    if (!on) return null;
    const signedIn = request.cookies.has(SIGNED_IN_COOKIE);
    const response = signedIn ? NextResponse.redirect(new URL('/home', request.url)) : NextResponse.next();
    response.cookies.delete(PREVIEW_COOKIE);
    return response;
  }
  if (!asked && !on) return null;
  const response = NextResponse.next();
  // No expiry: it ends with the browser session.
  if (!on) response.cookies.set(PREVIEW_COOKIE, '1', { path: '/', sameSite: 'lax' });
  return response;
}

export const config = {
  // Everything but API routes, Next's own files and files with an extension.
  matcher: ['/((?!api|_next/static|_next/image|.*\\..*).*)'],
};
