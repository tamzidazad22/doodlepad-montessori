import type { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: 'https://school.doodlepad.ai/',
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: 'https://school.doodlepad.ai/pilot',
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: 'https://school.doodlepad.ai/privacy',
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: 'https://school.doodlepad.ai/terms',
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]
}
