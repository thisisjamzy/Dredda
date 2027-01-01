import type { ReactNode } from 'react';
import { LedgerGate } from '@/src/processes/LedgerGate';

/** Its choices are saved to the person's ledger, so the ledger opens here too. */
export default function Layout({ children }: { children: ReactNode }) {
  return <LedgerGate>{children}</LedgerGate>;
}
