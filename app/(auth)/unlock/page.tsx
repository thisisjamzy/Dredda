import type { Metadata } from 'next';
import { UnlockScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Enter your PIN' };

export default function Page() {
  return <UnlockScreen />;
}
