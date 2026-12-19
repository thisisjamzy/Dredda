import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Transactions' };

export default function TransactionsPage() {
  return <PlannedScreen title="Transactions" />;
}
