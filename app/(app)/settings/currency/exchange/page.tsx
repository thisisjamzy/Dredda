import type { Metadata } from 'next';
import { SettingsScreen } from '@/src/screens/Settings';

export const metadata: Metadata = { title: 'Record an exchange' };

export default function Page() {
  return <SettingsScreen section={'exchange'} />;
}
