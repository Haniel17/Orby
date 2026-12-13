import type { NextConfig } from "next";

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
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
