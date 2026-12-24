import type { Metadata } from 'next';
import { OfflineScreen } from '@/src/screens/Offline';

export const metadata: Metadata = { title: 'No connection' };

/** The service worker shows this when a page can't load without the internet
 *  (@ducanh2912/next-pwa uses app/~offline as its fallback document). */
export default function Page() {
  return <OfflineScreen />;
}
