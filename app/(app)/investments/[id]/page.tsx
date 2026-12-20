import { Suspense } from 'react';
import type { Metadata } from 'next';
import { InvestmentScreen } from '@/src/screens/Investments';

export const metadata: Metadata = { title: 'Investment' };

export default async function InvestmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <InvestmentScreen id={decodeURIComponent(id)} />
    </Suspense>
  );
}
