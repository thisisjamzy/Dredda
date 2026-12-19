import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Forecast' };

export default function ForecastPage() {
  return <PlannedScreen title="Forecast" />;
}
