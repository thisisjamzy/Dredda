import type { Metadata, Viewport } from 'next';
import { WelcomeScreen } from '@/src/screens/Auth';

export const metadata: Metadata = { title: 'Welcome' };

// The page is red to the top edge, so the phone's status bar is red too
// (theme-color; iOS 15 and later and Android use it, in the browser and the
// installed app). Matches --color-card-brand. Every other page keeps the
// white set in app/layout.tsx.
export const viewport: Viewport = { themeColor: '#E9041E' };

export default function Page() {
  return <WelcomeScreen />;
}
