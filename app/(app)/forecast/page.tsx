import type { Metadata } from 'next';
import { ForecastScreen } from '@/src/screens/Forecast';

export const metadata: Metadata = { title: 'Forecast' };

export default function ForecastPage() {
  return <ForecastScreen />;
}
