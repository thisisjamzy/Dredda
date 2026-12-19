import type { Metadata } from 'next';
import { PublicNoteScreen } from '@/src/screens/PublicNote';

export const metadata: Metadata = { title: 'Terms' };

export default function Page() {
  return <PublicNoteScreen title="Terms" text="This page is being written." />;
}
