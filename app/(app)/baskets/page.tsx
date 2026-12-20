import { Suspense } from 'react';
import type { Metadata } from 'next';
import { BasketsScreen } from '@/src/screens/Baskets';

export const metadata: Metadata = { title: 'Baskets' };

export default function BasketsPage() {
  return (
    <Suspense>
      <BasketsScreen />
    </Suspense>
  );
}
