import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Analytics' };

export default function AnalyticsPage() {
  return <PlannedScreen title="Analytics" />;
}
