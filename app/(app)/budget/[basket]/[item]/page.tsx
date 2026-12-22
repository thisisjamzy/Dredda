import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { OTHER_INCOME_BASKET } from '@/src/core/shared/budget/otherIncome';
import { ItemScreen } from '@/src/screens/Budget';

export const metadata: Metadata = { title: 'Basket item' };

export default async function BudgetItemPage({ params }: { params: Promise<{ basket: string; item: string }> }) {
  const { basket, item } = await params;
  // Income in no basket (a loan, an investment, a gift) has its page under Income.
  if (decodeURIComponent(basket) === OTHER_INCOME_BASKET) redirect(`/income/${encodeURIComponent(decodeURIComponent(item))}`);
  return (
    <Suspense>
      <ItemScreen basketId={decodeURIComponent(basket)} itemId={decodeURIComponent(item)} />
    </Suspense>
  );
}
