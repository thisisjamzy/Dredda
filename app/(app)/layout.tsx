import type { ReactNode } from 'react';
import { LedgerGate } from '@/src/processes/LedgerGate';
import { SessionGate } from '@/src/processes/SessionGate';
import { AppShell } from '@/src/widgets/AppShell';

export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <LedgerGate>
        <AppShell>{children}</AppShell>
      </LedgerGate>
    </SessionGate>
  );
}
