import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { existsSync } from 'node:fs'

/** Jalankan API toko (server/api.ts) di dalam Vite dev server, jadi cukup `npm run dev`. */
const storeApi = (): Plugin => ({
  name: 'store-api',
  async configureServer(server) {
    // Muat .env (akses Jubelio, dll.) untuk server API saat development
    if (existsSync('.env')) process.loadEnvFile('.env')
    const { createApi } = await import('./server/api.ts')
    const { createRuntime, describeRuntime } = await import('./server/runtime.ts')
    const runtime = createRuntime()
    runtime.then(
      (rt) => server.config.logger.info(`  [api] ${describeRuntime(rt)}`),
      (e) => server.config.logger.error(`  [api] gagal menyiapkan database: ${e instanceof Error ? e.message : e}`),
    )
    const api = createApi(runtime)
    server.middlewares.use((req, res, next) => {
      void api(req, res, next)
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), storeApi()],
  server: {
    watch: { ignored: ['**/data/**', '**/_backup_src_sebelum_perombakan/**'] },
  },
})
