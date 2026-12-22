import type { NextConfig } from 'next'
import { withSentryConfig } from '@sentry/nextjs/config'

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The idle dev badge sits over the phone nav bar; errors and Insights still show.
  devIndicators: false,
  partialPrefetching: true,
  // No framing (clickjacking), no type guessing, no full URLs sent to other sites, and no camera or location.
  // The microphone is for Orby's own pages only (dictating in Orbit).
  headers: () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
      ],
    },
  ],
  poweredByHeader: false,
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

// Error alerts (src/lib/errors.ts). Vercel's Sentry integration sets these; with no token the build sends Sentry nothing.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  release: { inject: false }, // the version goes in a header, so returning visitors keep their saved files
  silent: true,
  telemetry: false,
  // Errors only: none of the speed tracking.
  autoInstrument: false,
  buildTimeInstrumentation: false,
  routeManifestInjection: false,
  suppressOnRouterTransitionStartWarning: true,
  bundleSizeOptimizations: { excludeDebugStatements: true, excludeTracing: true },
})
