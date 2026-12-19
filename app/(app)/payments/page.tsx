import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Payments calendar' };

export default function PaymentsCalendarPage() {
  return <PlannedScreen title="Payments calendar" />;
}
