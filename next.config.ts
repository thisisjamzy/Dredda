import type { NextConfig } from 'next';
import withPWAInit, { runtimeCaching as defaultRuntimeCaching } from '@ducanh2912/next-pwa';

const nextConfig: NextConfig = {
  devIndicators: false,
  // next-pwa attaches a webpack config. Next 16 builds with Turbopack by
  // default and refuses a webpack config unless this key is present, so
  // `npm run dev` stays on Turbopack (the service worker is off in
  // development) and `npm run build` uses --webpack to generate it.
  turbopack: {},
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
