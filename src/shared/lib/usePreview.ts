'use client';

import { useEffect, useState } from 'react';
import { hasPreviewCookie, previewAsked } from './preview';

/** Development only: ?preview shows the design's sample data without
 *  signing in, and it stays on from page to page (see preview.ts). Always
 *  false in production. null until the browser has been read. */
export function usePreview(): boolean | null {
  const [preview, setPreview] = useState<boolean | null>(null);
  useEffect(() => {
    // The address and the cookie are only known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview(process.env.NODE_ENV === 'development' && (previewAsked(new URLSearchParams(window.location.search)) ?? hasPreviewCookie(document.cookie)));
  }, []);
  return preview;
}
