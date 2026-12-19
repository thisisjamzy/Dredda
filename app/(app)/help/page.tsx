import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Help' };

export default function HelpPage() {
  return <PlannedScreen title="Help" />;
}
