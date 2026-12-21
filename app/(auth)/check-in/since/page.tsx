import type { Metadata } from 'next';
import { SinceScreen } from '@/src/screens/CheckIn';

export const metadata: Metadata = { title: 'Since you started' };

export default function Page() {
  return <SinceScreen />;
}
