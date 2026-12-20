import { Suspense } from 'react';
import type { Metadata } from 'next';
import { ReadyScreen } from '@/src/screens/Payments';

export const metadata: Metadata = { title: 'Ready to pay' };

export default function ReadyToPayPage() {
  return (
    <Suspense>
      <ReadyScreen />
    </Suspense>
  );
}
