import { Suspense } from 'react';
import type { Metadata } from 'next';
import { DebtsScreen } from '@/src/screens/Debts';

export const metadata: Metadata = { title: 'Debts' };

export default function DebtsPage() {
  return (
    <Suspense>
      <DebtsScreen />
    </Suspense>
  );
}
