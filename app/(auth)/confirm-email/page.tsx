import type { Metadata } from 'next';
import { ConfirmEmailScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Check your email' };

export default function Page() {
  return <ConfirmEmailScreen />;
}
