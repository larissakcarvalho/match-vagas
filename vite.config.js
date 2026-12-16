import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { handleAdzunaRequest } from './api/adzuna.js'
import { handleSourcesRequest } from './api/sources.js'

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

        if (pathname !== '/api/adzuna') {
          next()
          return
        }

        handleAdzunaRequest(request, response, { env }).catch(next)
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    localAdzunaApi({
      ...loadEnv(mode, process.cwd(), ''),
      ...process.env,
    }),
  ],
}))
