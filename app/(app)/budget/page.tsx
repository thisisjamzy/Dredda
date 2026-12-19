import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Budget' };

export default function BudgetPage() {
  return <PlannedScreen title="Budget" />;
}
