import { Suspense } from 'react';
import type { Metadata } from 'next';
import { ItemScreen } from '@/src/screens/Budget';

export const metadata: Metadata = { title: 'Basket item' };

export default async function BudgetItemPage({ params }: { params: Promise<{ basket: string; item: string }> }) {
  const { basket, item } = await params;
  return (
    <Suspense>
      <ItemScreen basketId={decodeURIComponent(basket)} itemId={decodeURIComponent(item)} />
    </Suspense>
  );
}
