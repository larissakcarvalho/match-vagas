// Configuração do Vite (dev server e build).
//
// O plugin localAdzunaApi existe para o desenvolvimento se comportar como a
// produção: na Vercel, /api/adzuna, /api/sources, /api/companies e /api/freelance são as
// funções serverless
// da pasta api/; localmente, este middleware chama os mesmos handlers, com
// as variáveis do .env. Assim o código do navegador usa sempre os mesmos
// caminhos /api/... e a chave da Adzuna nunca entra no bundle.
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { handleAdzunaRequest } from './api/adzuna.ts'
import { handleSourcesRequest } from './api/sources.ts'
import { handleCompaniesRequest } from './api/companies.ts'
import { handleFreelanceRequest } from './api/freelance.ts'

function localAdzunaApi(env) {
  return {
    name: 'local-adzuna-api',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = new URL(
          request.url || '/',
          'http://localhost',
        ).pathname

        if (pathname === '/api/sources') {
          handleSourcesRequest(request, response).catch(next)
          return
        }

        if (pathname === '/api/companies') {
          handleCompaniesRequest(request, response).catch(next)
          return
        }

        if (pathname === '/api/freelance') {
          handleFreelanceRequest(request, response).catch(next)
          return
        }

        if (pathname !== '/api/adzuna') {
          next()
          return
        }

        handleAdzunaRequest(request, response, { env }).catch(next)
      })
    },
  }
}

// loadEnv com prefixo vazio lê também variáveis sem VITE_ (como
// ADZUNA_APP_ID) — elas ficam só no processo do dev server, nunca são
// expostas ao código do navegador.
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    localAdzunaApi({
      ...loadEnv(mode, process.cwd(), ''),
      ...process.env,
    }),
  ],
}))
