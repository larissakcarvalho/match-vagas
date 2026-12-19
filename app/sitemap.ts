// Sitemap gerado pelo Next: só as páginas públicas entram. A rota do
// app (/app) é ferramenta pessoal de quem usa, sem conteúdo para
// indexar, e /api/ já está fora pelo robots.txt.
import type { MetadataRoute } from 'next'

const SITE_URL = 'https://match-vagas-tau.vercel.app'

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${SITE_URL}/`,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/como-funciona`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/privacidade`,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
  ]
}
