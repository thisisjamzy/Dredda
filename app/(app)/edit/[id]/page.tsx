import { Suspense } from 'react';
import type { Metadata } from 'next';
import { EditEntryScreen } from '@/src/screens/NewEntry';
import { TransactionsScreen } from '@/src/screens/Transactions';

export const metadata: Metadata = { title: 'Edit transaction' };

/** Edit transaction (build brief B3): its own address, drawn as a side window over the Transactions list. */
export default async function EditEntryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kind?: string }> }) {
  const [{ id }, { kind }] = await Promise.all([params, searchParams]);
  return (
    <Suspense>
      <TransactionsScreen />
      <EditEntryScreen id={decodeURIComponent(id)} record={kind === 'transfer' ? 'transfer' : 'transaction'} />
    </Suspense>
  );
}
