import { createServer, preview } from 'vite'

export async function startWeb(apiPort: number, port: number, built = false) {
  const common = {
    host: '127.0.0.1',
    port,
    strictPort: true,
    cors: false,
    proxy: { '/api': { target: 'http://127.0.0.1:' + apiPort, changeOrigin: false } },
  }
  if (built) return preview({ preview: common })
  const web = await createServer({
    server: {
      ...common,
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem}',
          '**/.git/**',
          '**/data/**',
          '**/*.db*',
          '**/.test-output/**',
        ],
      },
      watch: { ignored: ['**/data/**', '**/.test-output/**'] },
    },
  })
  try {
    await web.listen()
  } catch (error) {
    await web.close()
    throw error
  }
  return web
}
