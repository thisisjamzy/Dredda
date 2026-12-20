import { Suspense } from 'react';
import type { Metadata } from 'next';
import { DebtScreen } from '@/src/screens/Debts';

export const metadata: Metadata = { title: 'Debt' };

export default async function DebtPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <DebtScreen id={decodeURIComponent(id)} />
    </Suspense>
  );
}
