import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Settings' };

export default function SettingsPage() {
  return <PlannedScreen title="Settings" />;
}
