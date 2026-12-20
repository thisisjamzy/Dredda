import { Suspense } from 'react';
import type { Metadata } from 'next';
import { BudgetScreen } from '@/src/screens/Budget';

export const metadata: Metadata = { title: 'Budget' };

export default function BudgetPage() {
  return (
    <Suspense>
      <BudgetScreen />
    </Suspense>
  );
}
