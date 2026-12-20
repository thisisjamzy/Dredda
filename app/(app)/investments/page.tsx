import { Suspense } from 'react';
import type { Metadata } from 'next';
import { InvestmentsScreen } from '@/src/screens/Investments';

export const metadata: Metadata = { title: 'Investments' };

export default function InvestmentsPage() {
  return (
    <Suspense>
      <InvestmentsScreen />
    </Suspense>
  );
}
