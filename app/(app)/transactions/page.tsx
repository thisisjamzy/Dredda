import { Suspense } from 'react';
import type { Metadata } from 'next';
import { TransactionsScreen } from '@/src/screens/Transactions';

export const metadata: Metadata = { title: 'Transactions' };

export default function TransactionsPage() {
  return (
    <Suspense>
      <TransactionsScreen />
    </Suspense>
  );
}
