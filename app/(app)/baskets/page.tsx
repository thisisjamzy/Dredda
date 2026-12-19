import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Baskets' };

export default function BasketsPage() {
  return <PlannedScreen title="Baskets" />;
}
