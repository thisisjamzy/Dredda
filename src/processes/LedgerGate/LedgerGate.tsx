'use client';

// Opens the person's ledger for everything inside it, or moves their
// records to one first. In the preview nothing is read.

import type { ReactNode } from 'react';
import { LedgerProvider, useLedgerData } from '@/src/core/ledger/client';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { MoveRecords } from '@/src/features/MoveRecords';
import { usePreview } from '@/src/shared/lib/usePreview';

export function LedgerGate({ children }: { children: ReactNode }) {
  const preview = usePreview();
  if (preview) return <>{children}</>;
  return (
    <LedgerProvider>
      <Opened>{children}</Opened>
    </LedgerProvider>
  );
}

function Opened({ children }: { children: ReactNode }) {
  const l = useLedgerData();
  const { user } = useFirebaseUser();
  if (user && (l.status === 'none' || l.status === 'moving')) return <MoveRecords uid={user.uid} name={user.displayName ?? ''} />;
  return <>{children}</>;
}
