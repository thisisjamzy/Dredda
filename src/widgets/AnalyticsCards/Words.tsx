'use client';

import { Amount, useHiddenAmounts, wordParts } from '@/src/entities/Money';

const toNumber = (text: string) => Number(text.replace(/[^\d-]/g, ''));

/** A sentence whose amounts hide with every other amount. */
export function Words({ text }: { text: string }) {
  const [hidden] = useHiddenAmounts();
  return <>{wordParts(text).map((p, i) => (p.money && hidden ? <Amount key={i} value={toNumber(p.value)} /> : p.value))}</>;
}
