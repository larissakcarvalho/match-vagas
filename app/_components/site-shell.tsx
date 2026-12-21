// Casca das páginas públicas: cabeçalho com navegação e rodapé com a
// autoria do projeto. Componente de servidor (sem 'use client'), porque
// é só texto e links — nada aqui precisa rodar no navegador.
import Link from 'next/link'
import type { ReactNode } from 'react'

export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <header className="site-header">
        <Link className="site-brand" href="/">
          {/* Logo pública em SVG, servida de public/ como já era no Vite. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={34} height={34} />
          Match Vagas
        </Link>
        <nav className="site-nav" aria-label="Páginas do Match Vagas">
          <Link href="/demo">Demonstração</Link>
          <Link href="/como-funciona">Como funciona</Link>
          <Link href="/privacidade">Privacidade</Link>
          <Link className="site-nav-cta" href="/app">
            Abrir o app
          </Link>
        </nav>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">
        <span>
          Match Vagas — um projeto de{' '}
          <a href="https://github.com/larissakcarvalho">Larissa Carvalho</a>
        </span>
        <span>
          <Link href="/demo">Demonstração</Link>
          {' · '}
          <Link href="/como-funciona">Como funciona</Link>
          {' · '}
          <Link href="/privacidade">Privacidade</Link>
          {' · '}
          <Link href="/app">Abrir o app</Link>
        </span>
      </footer>
    </div>
  )
}
