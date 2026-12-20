import type { Metadata } from 'next';
import { PublicNoteScreen } from '@/src/screens/PublicNote';

export const metadata: Metadata = { title: 'Careers' };

export default function Page() {
  return <PublicNoteScreen title="Careers" text="This page is being written." />;
}
