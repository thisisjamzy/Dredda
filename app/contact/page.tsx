import type { Metadata } from 'next';
import { PublicNoteScreen } from '@/src/screens/PublicNote';

export const metadata: Metadata = { title: 'Contact us' };

export default function Page() {
  return <PublicNoteScreen title="Contact us" text="This page is being written." />;
}
