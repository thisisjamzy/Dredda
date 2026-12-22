import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SourceScreen } from '@/src/screens/Income';

export const metadata: Metadata = { title: 'Income' };

export default async function OneIncomePage({ params }: { params: Promise<{ line: string }> }) {
  const { line } = await params;
  return (
    <Suspense>
      <SourceScreen lineId={decodeURIComponent(line)} />
    </Suspense>
  );
}
