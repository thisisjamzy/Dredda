import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Debts' };

export default function DebtsPage() {
  return <PlannedScreen title="Debts" />;
}
