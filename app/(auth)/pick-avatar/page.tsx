import type { Metadata } from 'next';
import { PickAvatarScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Pick your avatar' };

export default function Page() {
  return <PickAvatarScreen />;
}
