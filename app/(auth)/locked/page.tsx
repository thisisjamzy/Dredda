import type { Metadata } from 'next';
import { LockedScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Sign in again' };

export default function Page() {
  return <LockedScreen />;
}
