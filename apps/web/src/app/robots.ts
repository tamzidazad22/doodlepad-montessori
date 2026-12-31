import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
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
      ],
    },
    host: 'https://school.doodlepad.ai',
    sitemap: 'https://school.doodlepad.ai/sitemap.xml',
  }
}
