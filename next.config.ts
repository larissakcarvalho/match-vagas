// Configuração do Next.js (migração do caminho B: páginas públicas no
// servidor e a área do app client-side, como já era no Vite).
//
// As imagens públicas (OG, ícones) já são arquivos prontos em public/,
// então o otimizador de imagens do Next não é necessário.
//
// Cabeçalhos de segurança em todas as rotas do Next: o app lida com
// currículo/perfil no navegador e mostra muito conteúdo vindo de feeds
// externos, então vale a defesa em profundidade além do escape do
// React. A CSP começa em modo Report-Only (só relata violações, não
// bloqueia) porque a IA local (WebGPU/WASM + download do modelo no
// Hugging Face) e o leitor de PDF (worker) precisam ser observados em
// produção antes de apertar para valer; os demais cabeçalhos já valem.
// As rotas /api/* são funções da Vercel fora do Next: os cabeçalhos
// delas estão no vercel.json.
import type { NextConfig } from 'next'

const CSP_REPORT_ONLY = [
  "default-src 'self'",
  // Next injeta scripts inline de hidratação; WASM é da IA local.
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // IA local baixa o modelo do Hugging Face na primeira vez.
  "connect-src 'self' https://huggingface.co https://*.hf.co https://cdn-lfs.huggingface.co",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const CABECALHOS_SEGURANCA = [
  { key: 'Content-Security-Policy-Report-Only', value: CSP_REPORT_ONLY },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Não há motivo para embutir o app em iframe de terceiros.
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
]

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: CABECALHOS_SEGURANCA,
      },
    ]
  },
}

export default nextConfig
