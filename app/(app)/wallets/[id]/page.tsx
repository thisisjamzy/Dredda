import { Suspense } from 'react';
import type { Metadata } from 'next';
import { WalletScreen } from '@/src/screens/Wallet';

export const metadata: Metadata = { title: 'Wallet' };

export default async function WalletPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <WalletScreen id={decodeURIComponent(id)} />
    </Suspense>
  );
}
