import { Suspense } from 'react';
import type { Metadata } from 'next';
import { IncomeScreen } from '@/src/screens/Budget';

export const metadata: Metadata = { title: 'Income' };

export default async function IncomePage({ params }: { params: Promise<{ line: string }> }) {
  const { line } = await params;
  return (
    <Suspense>
      <IncomeScreen lineId={decodeURIComponent(line)} />
    </Suspense>
  );
}
