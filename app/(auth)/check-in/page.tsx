import { Suspense } from 'react';
import type { Metadata } from 'next';
import { CheckInScreen } from '@/src/screens/CheckIn';

export const metadata: Metadata = { title: 'Money check-in' };

export default function Page() {
  return (
    <Suspense>
      <CheckInScreen />
    </Suspense>
  );
}
