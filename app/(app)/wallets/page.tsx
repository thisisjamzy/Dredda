import { Suspense } from 'react';
import type { Metadata } from 'next';
import { WalletsScreen } from '@/src/screens/Wallets';

export const metadata: Metadata = { title: 'Wallets' };

export default function WalletsPage() {
  return (
    <Suspense>
      <WalletsScreen />
    </Suspense>
  );
}
