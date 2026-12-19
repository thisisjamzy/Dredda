import type { Metadata } from 'next';
import { LandingScreen } from '@/src/screens/Landing';

export const metadata: Metadata = {
  title: { absolute: 'Dredda: big plans start small' },
  description: 'Dredda shows where your money is, plans where it should go and warns you months before it runs short.',
};

export default function LandingPage() {
  return <LandingScreen />;
}
