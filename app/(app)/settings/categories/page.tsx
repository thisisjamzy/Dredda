import type { Metadata } from 'next';
import { PlannedScreen } from '@/src/screens/Planned';

export const metadata: Metadata = { title: 'Categories' };

export default function CategoriesPage() {
  return <PlannedScreen title="Categories" />;
}
