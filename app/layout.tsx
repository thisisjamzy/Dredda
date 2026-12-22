import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers, inter, sora } from '@/src/app';
import '@/src/styles/index.css';

// Shared links need full image addresses. NEXT_PUBLIC_SITE_URL can name another one.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.dredda.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'Dredda', template: '%s · Dredda' },
  description: 'Know where your money goes, and plan where it should go next.',
  applicationName: 'Dredda',
  openGraph: { type: 'website', siteName: 'Dredda', locale: 'en_GB' },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { capable: true, title: 'Dredda', statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={`${sora.variable} ${inter.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
