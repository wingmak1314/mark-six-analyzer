import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { createReadStream, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT_JSON_FILES = new Set(['/history_full.json', '/payouts.json', '/jdb.json'])

function serveParentDataPlugin() {
  const repoRoot = resolve(process.cwd(), '..')
  const handler = (req: { url?: string }, res: { setHeader: (k: string, v: string) => void }, next: () => void) => {
    const cleanPath = (req.url || '').split('?')[0]
    if (ROOT_JSON_FILES.has(cleanPath)) {
      const target = resolve(repoRoot, cleanPath.slice(1))
      if (existsSync(target)) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        createReadStream(target).pipe(res as unknown as NodeJS.WritableStream)
        return
      }
    }
    next()
  }
  return {
    name: 'serve-parent-json-data',
    configureServer(server: { middlewares: { use: (fn: typeof handler) => void } }) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server: { middlewares: { use: (fn: typeof handler) => void } }) {
      server.middlewares.use(handler)
    },
  }
}

// https://vite.dev/config/
// base: './' → relative asset paths, works on GitHub Pages subpath (/mark-six-analyzer/)
export default defineConfig({
  base: './',
  plugins: [react(), serveParentDataPlugin()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
  },
})
