import type { NextConfig } from "next";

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
  '/schedule',
  '/settings',
  '/messages',
  '/curriculum',
  '/classes',
  '/families',
]

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: '/pricing',
        destination: '/pilot',
        permanent: true,
      },
    ];
  },
  async headers() {
    return PRIVATE_PREFIXES.map((prefix) => ({
      source: `${prefix}/:path*`,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }))
  },
};

export default nextConfig;
