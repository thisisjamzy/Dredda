import type { Metadata } from 'next';
import { HelpScreen } from '@/src/screens/Help';

export const metadata: Metadata = { title: 'Help' };

export default function HelpPage() {
  return <HelpScreen />;
}
