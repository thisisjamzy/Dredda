import { Suspense } from 'react';
import type { Metadata } from 'next';
import { IncomePlanScreen } from '@/src/screens/Budget';

export const metadata: Metadata = { title: 'Income plan' };

export default function IncomePlanPage() {
  return (
    <Suspense>
      <IncomePlanScreen />
    </Suspense>
  );
}
