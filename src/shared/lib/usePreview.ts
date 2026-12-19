'use client';

import { useEffect, useState } from 'react';

/** Development only: ?preview shows a page with the design's sample data,
 *  without signing in. Always false in production. null until the
 *  address has been read in the browser. */
export function usePreview(): boolean | null {
  const [preview, setPreview] = useState<boolean | null>(null);
  useEffect(() => {
    // The address is only known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview(process.env.NODE_ENV === 'development' && new URLSearchParams(window.location.search).has('preview'));
  }, []);
  return preview;
}
