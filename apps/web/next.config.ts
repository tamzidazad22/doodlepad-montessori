import type { NextConfig } from "next";
import { APP_VERSION } from "./src/lib/version";
import { REMOVED_ROUTE_REDIRECTS } from "./src/lib/removed-routes";

const PRIVATE_PREFIXES = [
  '/admin',
  '/api',
  '/auth',
  '/dashboard',
  '/enrol',
  '/reset-password',
  '/login',
  '/signup',
  '/students',
  '/attendance',
  '/billing',
  '/settings',
  '/montessori',
  '/classes',
  '/families',
]

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg', 'pg-connection-string'],
  typescript: {
    ignoreBuildErrors: true,
  },
  async redirects() {
    return [
      {
        source: '/pricing',
        destination: '/pilot',
        permanent: true,
      },
      ...REMOVED_ROUTE_REDIRECTS.map((route) => ({ ...route, permanent: false })),
    ];
  },
  async headers() {
    return PRIVATE_PREFIXES.map((prefix) => ({
      source: `${prefix}/:path*`,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }))
  },
};

// Sentry's build wrapper is only used to upload source maps, so it is loaded only when the upload
// credentials are set. Without them the exported config is exactly nextConfig above. Runtime error
// reporting does not need it (see src/instrumentation.ts and src/instrumentation-client.ts).
export default async function config(): Promise<NextConfig> {
  if (!process.env.SENTRY_AUTH_TOKEN || !process.env.SENTRY_ORG || !process.env.SENTRY_PROJECT) {
    return nextConfig;
  }
  const { withSentryConfig } = await import("@sentry/nextjs/config");
  return withSentryConfig(nextConfig, {
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    authToken: process.env.SENTRY_AUTH_TOKEN,
    release: { name: APP_VERSION },
    // Uploads the browser source maps, then deletes them so they are not served publicly.
    sourcemaps: { delete: true },
    widenClientFileUpload: true,
    silent: !process.env.CI,
    telemetry: false,
  });
}
