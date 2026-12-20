'use client';

import { wordParts } from '../model/format';
import { useHiddenAmounts } from '../model/hiddenAmounts';
import { Amount } from './Amount';

const toNumber = (text: string) => Number(text.replace(/[^\d-]/g, ''));

/** A sentence whose amounts hide with every other amount. */
export function Words({ text }: { text: string }) {
  const [hidden] = useHiddenAmounts();
  return <>{wordParts(text).map((p, i) => (p.money && hidden ? <Amount key={i} value={toNumber(p.value)} /> : p.value))}</>;
}
