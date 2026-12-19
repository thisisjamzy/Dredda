import type { ReactNode } from 'react';
import { SessionGate } from '@/src/processes/SessionGate';
import { AppShell } from '@/src/widgets/AppShell';

export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <AppShell>{children}</AppShell>
    </SessionGate>
  );
}
