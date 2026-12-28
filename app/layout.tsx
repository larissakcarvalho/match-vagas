// Layout raiz do Next.js: vale para as páginas públicas (início, como
// funciona e privacidade) e para a rota do app (/app). Os metadados
// reaproveitam o cartão de compartilhamento e a indexação que já
// existiam no index.html do Vite, agora pela Metadata API do Next —
// cada página pública sobrescreve título e descrição próprios.
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import RegistrarServiceWorker from './_components/registrar-sw'
import '../src/index.css'
import './site.css'

const SITE_URL = 'https://match-vagas-tau.vercel.app'
const DESCRIPTION =
  'Busque vagas em 14 fontes públicas, veja a compatibilidade com seu perfil sem nota inventada e acompanhe suas candidaturas. Seus dados ficam só no seu navegador.'
const OG_DESCRIPTION =
  'Busque vagas em 14 fontes públicas, veja a compatibilidade com seu perfil sem nota inventada e acompanhe suas candidaturas. Um projeto de Larissa Carvalho.'
const OG_IMAGE_ALT =
  'Match Vagas — vagas que combinam com você. Busque em 14 fontes, veja a compatibilidade com seu perfil e acompanhe suas candidaturas.'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Match Vagas — vagas que combinam com você',
    template: '%s · Match Vagas',
  },
  description: DESCRIPTION,
  authors: [{ name: 'Larissa Carvalho', url: 'https://github.com/larissakcarvalho' }],
  robots: { index: true, follow: true },
  alternates: { canonical: '/' },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/logo.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  appleWebApp: {
    capable: true,
    title: 'Match Vagas',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: 'Match Vagas',
    title: 'Match Vagas — vagas que combinam com você',
    description: OG_DESCRIPTION,
    url: '/',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        type: 'image/png',
        alt: OG_IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Match Vagas — vagas que combinam com você',
    description: OG_DESCRIPTION,
    images: [{ url: '/og-image.png', alt: OG_IMAGE_ALT }],
  },
}

export const viewport: Viewport = {
  themeColor: '#f6f7fb',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <RegistrarServiceWorker />
        {children}
      </body>
    </html>
  )
}
