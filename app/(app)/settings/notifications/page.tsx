import type { Metadata } from 'next';
import { SettingsScreen } from '@/src/screens/Settings';

export const metadata: Metadata = { title: 'Notifications' };

export default function Page() {
  return <SettingsScreen section={'notifications'} />;
}
