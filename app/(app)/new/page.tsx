import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'New entry' };

export default function NewEntryPage() {
  return <PlannedScreen title="New entry" />;
}
