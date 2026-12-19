import type { Metadata } from 'next';
import { ForgotPinScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Forgot your PIN?' };

export default function Page() {
  return <ForgotPinScreen />;
}
