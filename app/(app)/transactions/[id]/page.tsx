import { Suspense } from 'react';
import type { Metadata } from 'next';
import { TransactionsScreen } from '@/src/screens/Transactions';

export const metadata: Metadata = { title: 'Transaction' };

export default async function TransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <TransactionsScreen openId={decodeURIComponent(id)} />
    </Suspense>
  );
}
