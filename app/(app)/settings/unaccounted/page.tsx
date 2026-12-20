import type { Metadata } from 'next';
import { SettingsScreen } from '@/src/screens/Settings';

export const metadata: Metadata = { title: 'Unaccounted money' };

export default function Page() {
  return <SettingsScreen section="unaccounted" />;
}
