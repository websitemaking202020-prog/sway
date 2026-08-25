import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Empty turbopack config to silence warning
  turbopack: {},
};

// Conditionally apply PWA only in production
const config = process.env.NODE_ENV === 'production'
  ? (async () => {
      const withPWA = (await import('next-pwa')).default({
        dest: 'public',
        register: true,
        skipWaiting: true,
      }) as any;
      return withPWA(nextConfig);
    })()
  : nextConfig;

export default config;
