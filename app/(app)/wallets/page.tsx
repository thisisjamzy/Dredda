import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Wallets' };

export default function WalletsPage() {
  return <PlannedScreen title="Wallets" />;
}
