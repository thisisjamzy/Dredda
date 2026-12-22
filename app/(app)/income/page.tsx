import { Suspense } from 'react';
import type { Metadata } from 'next';
import { IncomeScreen } from '@/src/screens/Income';

export const metadata: Metadata = { title: 'Income' };

export default function IncomePage() {
  return (
    <Suspense>
      <IncomeScreen />
    </Suspense>
  );
}
