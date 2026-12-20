'use client';

import { useEffect, useRef } from 'react';
import { animate, useInView, useReducedMotion } from 'motion/react';
import { countUp } from '@/src/shared/motion/tokens';

/** A figure that counts up from zero the first time it comes into view.
 *  Screen readers get the finished figure. */
export function CountUp({ value, suffix = '' }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const still = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || !seen || still || value === 0) return;
    const run = animate(0, value, { ...countUp, onUpdate: (v) => (el.textContent = `${Math.round(v)}${suffix}`) });
    return () => {
      run.stop();
      el.textContent = `${value}${suffix}`;
    };
  }, [seen, still, value, suffix]);

  return (
    <>
      <span className="visually-hidden">{`${value}${suffix}`}</span>
      <span ref={ref} aria-hidden>{`${value}${suffix}`}</span>
    </>
  );
}
