import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Check your balances' };

export default function BalanceCheckPage() {
  return <PlannedScreen title="Check your balances" />;
}
