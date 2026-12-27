import { useLayoutEffect } from 'react';

// Only the view in focus scrolls (James, 27 December 2026): while a menu,
// drawer, window or panel is open, the page behind it stays still. iPhone
// Safari ignores overflow: hidden on the body for touch scrolling, so the
// body is pinned in place (position: fixed at the current scroll) and put
// back where it was on close. Several can be open at once (a window over the
// drawer): the page is released when the last one closes.

let holders = 0;
let saved: { y: number; html: string; body: Record<string, string> } | null = null;
// Only these are changed and put back, so other styles on the page (the
// status bar tint on html and body) are left alone.
const PINNED = ['position', 'top', 'left', 'right', 'width', 'overflow'] as const;

function hold() {
  holders += 1;
  if (holders > 1) return;
  const { documentElement: html, body } = document;
  const y = window.scrollY;
  saved = { y, html: html.style.overflow, body: Object.fromEntries(PINNED.map((k) => [k, body.style[k]])) };
  html.style.overflow = 'hidden';
  Object.assign(body.style, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' });
}

function release() {
  holders = Math.max(0, holders - 1);
  if (holders > 0 || !saved) return;
  const { y, html, body } = saved;
  saved = null;
  document.documentElement.style.overflow = html;
  Object.assign(document.body.style, body);
  window.scrollTo(0, y);
}

/** Holds the page still while `active`. */
export function useScrollLock(active: boolean) {
  useLayoutEffect(() => {
    if (!active || typeof document === 'undefined') return;
    hold();
    return release;
  }, [active]);
}
