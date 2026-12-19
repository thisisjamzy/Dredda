import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Investments' };

export default function InvestmentsPage() {
  return <PlannedScreen title="Investments" />;
}
