import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Home' };

export default function HomePage() {
  return <PlannedScreen title="Home" />;
}
