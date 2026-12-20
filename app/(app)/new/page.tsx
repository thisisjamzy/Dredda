import { Suspense } from 'react';
import type { Metadata } from 'next';
import { NewEntryScreen } from '@/src/screens/NewEntry';

export const metadata: Metadata = { title: 'New entry' };

export default function NewEntryPage() {
  return (
    <Suspense>
      <NewEntryScreen />
    </Suspense>
  );
}
