import type { NextConfig } from 'next';
import withPWAInit, { runtimeCaching as defaultRuntimeCaching } from '@ducanh2912/next-pwa';

const nextConfig: NextConfig = {
  devIndicators: false,
  // next-pwa attaches a webpack config. Next 16 builds with Turbopack by
  // default and refuses a webpack config unless this key is present, so
  // `npm run dev` stays on Turbopack (the service worker is off in
  // development) and `npm run build` uses --webpack to generate it.
  turbopack: {},
  // Dredda lives at www.dredda.com. Vercel's own address sends people to the
  // same page there. Preview deployments have other addresses and stay put;
  // so do API calls and the service worker, which may not be redirected.
  async redirects() {
    return [
      {
        source: '/:path((?!api/|_next/|sw\\.js|workbox-|swe-worker-).*)',
        has: [{ type: 'host', value: 'dredda\\.vercel\\.app' }],
        destination: 'https://www.dredda.com/:path',
        permanent: true,
      },
    ];
  },
};

// Ledger data is cached by Firestore's own persistent local cache
// (src/core/shared/config/firebaseClient.ts), not by the service worker.
const withPWA = withPWAInit({
  dest: 'public',
  register: true,
  disable: process.env.NODE_ENV === 'development',
  workboxOptions: {
    runtimeCaching: [
      {
        urlPattern: /\/(icons|brand)\/.*/i,
        handler: 'CacheFirst',
        options: { cacheName: 'dredda-brand-assets', expiration: { maxEntries: 64, maxAgeSeconds: 60 * 60 * 24 * 30 } },
      },
      ...defaultRuntimeCaching,
    ],
  },
});

export default withPWA(nextConfig);
