import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SettingsScreen } from '@/src/screens/Settings';

export const metadata: Metadata = { title: 'Your requests' };

export default function Page() {
  return (
    <Suspense>
      <SettingsScreen section={'requests'} />
    </Suspense>
  );
}
