import type { Metadata } from 'next';
import { PublicNoteScreen } from '@/src/screens/PublicNote';

export const metadata: Metadata = { title: 'About' };

export default function Page() {
  return <PublicNoteScreen title="About" text="This page is being written." />;
}
