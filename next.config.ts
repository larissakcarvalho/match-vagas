// Configuração do Next.js (migração do caminho B: páginas públicas no
// servidor e a área do app client-side, como já era no Vite).
//
// A configuração é mínima de propósito: nada aqui muda o comportamento
// do app. As imagens públicas (OG, ícones) já são arquivos prontos em
// public/, então o otimizador de imagens do Next não é necessário.
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
}

export default nextConfig
