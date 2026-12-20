import { Suspense } from 'react';
import type { Metadata } from 'next';
import { BasketScreen } from '@/src/screens/Basket';

export const metadata: Metadata = { title: 'Basket' };

export default async function BasketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <BasketScreen id={decodeURIComponent(id)} />
    </Suspense>
  );
}
