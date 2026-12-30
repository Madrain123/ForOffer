import { fileURLToPath } from 'node:url'
import { startApi } from './api.ts'
import { startWeb } from './web.ts'

const args = process.argv.slice(2)
const database = fileURLToPath(new URL('../data/foroffer.db', import.meta.url))
const port = 3001
const api = args.includes('--web') ? null : await startApi(database, port)
if (api) console.log('ForOffer API  http://127.0.0.1:' + port + '  SQLite  ' + database)
let web: Awaited<ReturnType<typeof startWeb>> | undefined
try {
  if (!args.includes('--api')) {
    web = await startWeb(port, 5173, args.includes('--preview'))
    web.printUrls()
  }
} catch (error) {
  await api?.close()
  throw error
}
async function stop() {
  await web?.close()
  await api?.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
