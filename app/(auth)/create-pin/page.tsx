import type { Metadata } from 'next';
import { CreatePinScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Create your PIN' };

export default function Page() {
  return <CreatePinScreen />;
}
