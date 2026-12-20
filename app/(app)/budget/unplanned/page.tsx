import { Suspense } from 'react';
import type { Metadata } from 'next';
import { UnplannedScreen } from '@/src/screens/Budget';

export const metadata: Metadata = { title: 'Unplanned spending' };

export default function UnplannedPage() {
  return (
    <Suspense>
      <UnplannedScreen />
    </Suspense>
  );
}
