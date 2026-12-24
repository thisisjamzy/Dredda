'use client';

import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { ConnectionBanner } from '@/src/widgets/ConnectionBanner';

/** Global providers, and the offline bar on every page. Reduced motion is set once here: people who ask their
 *  device for less motion get instant changes everywhere (docs/MOTION.md 2). */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <ConnectionBanner />
    </MotionConfig>
  );
}
