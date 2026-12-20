import type { Metadata } from 'next';
import { SettingsScreen } from '@/src/screens/Settings';

export const metadata: Metadata = { title: 'Balance checks' };

export default function Page() {
  return <SettingsScreen section="checks" />;
}
