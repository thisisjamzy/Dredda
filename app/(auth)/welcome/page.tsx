import type { Metadata } from 'next';
import { WelcomeScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Welcome' };

export default function Page() {
  return <WelcomeScreen />;
}
