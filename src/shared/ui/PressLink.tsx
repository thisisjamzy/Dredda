'use client';

import Link from 'next/link';
import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { motion } from 'motion/react';
import { lift, press, snap } from '@/src/shared/motion/tokens';

const MotionLink = motion.create(Link);

type Props = ComponentPropsWithoutRef<typeof MotionLink> & {
  /** Lift on hover, for cards that open something. */
  liftOnHover?: boolean;
};

/** A Next.js link with the same hover and press as PressButton. */
export const PressLink = forwardRef<HTMLAnchorElement, Props>(function PressLink({ liftOnHover = false, ...props }, ref) {
  return <MotionLink ref={ref} whileHover={liftOnHover ? lift : { opacity: 0.88 }} whileTap={press} transition={snap} {...props} />;
});
