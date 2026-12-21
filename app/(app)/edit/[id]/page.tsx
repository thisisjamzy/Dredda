import { Suspense } from 'react';
import type { Metadata } from 'next';
import { EditEntryScreen } from '@/src/screens/NewEntry';

export const metadata: Metadata = { title: 'Edit entry' };

export default async function EditEntryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kind?: string }> }) {
  const [{ id }, { kind }] = await Promise.all([params, searchParams]);
  return (
    <Suspense>
      <EditEntryScreen id={decodeURIComponent(id)} record={kind === 'transfer' ? 'transfer' : 'transaction'} />
    </Suspense>
  );
}
