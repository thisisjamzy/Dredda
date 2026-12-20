// Sample mode, development only. Opening a page with ?preview turns it on
// and proxy.ts sets this cookie, so every link keeps showing the sample
// data. ?preview=off, signing out or opening sign in turns it off.

export const PREVIEW_COOKIE = 'dredda-preview';

/** What an address asks for: on, off, or nothing. */
export function previewAsked(params: URLSearchParams): boolean | null {
  return params.has('preview') ? params.get('preview') !== 'off' : null;
}

export function hasPreviewCookie(cookies: string): boolean {
  return cookies.split(';').some((c) => c.trim() === `${PREVIEW_COOKIE}=1`);
}
