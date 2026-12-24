// The PIN pad's keys, and a new order of its digits each time it is shown.
// Pure, tested in test/pinPad.test.ts.

export const PIN_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'] as const;
export type PinKey = (typeof PIN_KEYS)[number];
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;

/** The ten digits in a new order (James, 24 December 2026): someone watching
 *  can't learn the PIN from where the fingers go. The blank and the delete
 *  key stay in the bottom corners. */
export function shuffledKeys(random: () => number = Math.random): PinKey[] {
  const d: PinKey[] = [...DIGITS];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return [...d.slice(0, 9), '', d[9], 'back'];
}
