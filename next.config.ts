import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The idle dev badge sits over the phone nav bar; errors and Insights still show.
  devIndicators: false,
  partialPrefetching: true,
  // OrbyProvider renders an empty shell until stored data loads, so segment validation cannot see
  // the pages. Validate only segments that export `instant`; the dev overlay would otherwise flag every page.
  experimental: {
    instantInsights: { validationLevel: 'manual-warning' },
    // Pages are shells filled from the store on the device, so a prefetched page stays good until the next deploy;
    // keeping it an hour (not 5 minutes) means a tap rarely waits on the network.
    staleTimes: { static: 3600 },
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
