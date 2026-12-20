import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MovesScreen } from '@/src/screens/Budget';

export const metadata: Metadata = { title: 'Money to move' };

export default function MovesPage() {
  return (
    <Suspense>
      <MovesScreen />
    </Suspense>
  );
}
