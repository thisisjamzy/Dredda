import type { Metadata } from 'next';
import { HomeScreen } from '@/src/screens/Home';

export const metadata: Metadata = { title: 'Home' };

export default function HomePage() {
  return <HomeScreen />;
}
