import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AnalyticsScreen } from '@/src/screens/Analytics';

export const metadata: Metadata = { title: 'Analytics' };

export default function AnalyticsPage() {
  return (
    <Suspense>
      <AnalyticsScreen />
    </Suspense>
  );
}
