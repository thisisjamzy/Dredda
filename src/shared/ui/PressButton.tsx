'use client';

import { forwardRef, useEffect, useRef, useState, type ComponentPropsWithoutRef, type MouseEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { BUSY_DELAY_MS, press, snap } from '@/src/shared/motion/tokens';
import { Spinner } from './Spinner';

type Props = ComponentPropsWithoutRef<typeof motion.button> & {
  /** Lift on hover, for cards that open something. */
  liftOnHover?: boolean;
  /** Busy from outside, such as a form that is sending. */
  loading?: boolean;
};

const isThenable = (v: unknown): v is PromiseLike<unknown> => typeof (v as PromiseLike<unknown> | null)?.then === 'function';

/** Every button in Dredda: a small lift on hover (real pointers only) and a
 *  press to 0.97 on tap (docs/MOTION.md section 3). When its click starts
 *  something that takes time (the handler returns a promise), or `loading`
 *  is set, it takes no more clicks and shows a busy circle until it ends. */
export const PressButton = forwardRef<HTMLButtonElement, Props>(function PressButton(
  { liftOnHover = false, type = 'button', loading = false, disabled, onClick, children, ...props },
  ref,
) {
  const [pending, setPending] = useState(false);
  const [shown, setShown] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const busy = loading || pending;
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const result: unknown = (onClick as ((e: MouseEvent<HTMLButtonElement>) => unknown) | undefined)?.(e);
    if (!isThenable(result)) return;
    setPending(true);
    const timer = setTimeout(() => live.current && setShown(true), BUSY_DELAY_MS);
    const done = () => {
      clearTimeout(timer);
      if (!live.current) return;
      setPending(false);
      setShown(false);
    };
    result.then(done, done);
  };

  return (
    <motion.button
      ref={ref}
      type={type}
      whileHover={liftOnHover ? { y: -2 } : { opacity: 0.88 }}
      whileTap={press}
      transition={snap}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={click}
      {...props}
    >
      {children as ReactNode}
      {(loading || shown) && <Spinner />}
    </motion.button>
  );
});
