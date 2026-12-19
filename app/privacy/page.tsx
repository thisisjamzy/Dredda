import type { Metadata } from 'next';
import { PublicNoteScreen } from '@/src/screens/PublicNote';

export const metadata: Metadata = { title: 'Privacy' };

export default function Page() {
  return <PublicNoteScreen title="Privacy" text="This page is being written." />;
}
