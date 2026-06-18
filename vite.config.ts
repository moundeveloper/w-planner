import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

const devSettingsPath = path.resolve('.nebula-settings', 'settings.json')

const readJsonBody = async (req: import('node:http').IncomingMessage) => {
  const chunks: Buffer[] = []

  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }

  const body = Buffer.concat(chunks).toString('utf8')
  return body ? JSON.parse(body) : {}
}

const sendJson = (res: import('node:http').ServerResponse, status: number, data: unknown) => {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
}

const nebulaSettingsApi = () => ({
  name: 'nebula-settings-api',
  configureServer(server: import('vite').ViteDevServer) {
    server.middlewares.use('/api/settings', async (req, res) => {
      try {
        if (req.method === 'GET') {
          try {
            const raw = await readFile(devSettingsPath, 'utf8')
            return sendJson(res, 200, JSON.parse(raw))
          } catch {
            return sendJson(res, 200, null)
          }
        }

        if (req.method === 'POST') {
          const payload = await readJsonBody(req)
          await mkdir(path.dirname(devSettingsPath), { recursive: true })
          await writeFile(devSettingsPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
          return sendJson(res, 200, { saved: true })
        }

        return sendJson(res, 405, { error: 'Method not allowed' })
      } catch (error) {
        return sendJson(res, 500, { error: error instanceof Error ? error.message : 'Unknown error' })
      }
    })
  },
})

export default defineConfig({
  plugins: [vue(), vueDevTools(), nebulaSettingsApi()],
  build: {
    outDir: 'resources',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
