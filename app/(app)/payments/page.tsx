import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PaymentsScreen } from '@/src/screens/Payments';

export const metadata: Metadata = { title: 'Payments calendar' };

export default function PaymentsCalendarPage() {
  return (
    <Suspense>
      <PaymentsScreen />
    </Suspense>
  );
}
