'use client';

import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { motion } from 'motion/react';
import { press, snap } from '@/src/shared/motion/tokens';

type Props = ComponentPropsWithoutRef<typeof motion.button> & {
  /** Lift on hover, for cards that open something. */
  liftOnHover?: boolean;
};

/** Every button in Dredda: a small lift on hover (real pointers only) and a
 *  press to 0.97 on tap (docs/MOTION.md section 3). */
export const PressButton = forwardRef<HTMLButtonElement, Props>(function PressButton(
  { liftOnHover = false, type = 'button', ...props },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      whileHover={liftOnHover ? { y: -2 } : { opacity: 0.88 }}
      whileTap={press}
      transition={snap}
      {...props}
    />
  );
});
