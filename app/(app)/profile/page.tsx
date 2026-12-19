import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Profile' };

export default function ProfilePage() {
  return <PlannedScreen title="Profile" />;
}
