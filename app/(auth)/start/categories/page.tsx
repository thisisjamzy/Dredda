import type { Metadata } from 'next';
import { CategoriesScreen } from '@/src/screens/Start';

export const metadata: Metadata = { title: 'Your categories' };

export default function Page() {
  return <CategoriesScreen />;
}
