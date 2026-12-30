import { createServer, type IncomingMessage } from 'node:http'
import { ApiError, ResumeStore } from './database.ts'
import type { Resume } from '../src/model.ts'
import type { LegacyLibrary } from '../src/storage.ts'
import type { Material, MaterialBatch, MaterialKind } from '../src/material.ts'

async function readBody(req: IncomingMessage) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
    throw new ApiError(415, '请发送 JSON 数据。')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 32 * 1024 * 1024) throw new ApiError(413, '本次写入超过 32 MB，请先下载备份。')
    chunks.push(chunk)
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error()
    return data as Record<string, unknown>
  } catch {
    throw new ApiError(400, '请求内容不是有效的 JSON 对象。')
  }
}

async function route(req: IncomingMessage, store: ResumeStore) {
  const host = req.headers.host || ''
  if (
    !/^(127\.0\.0\.1|localhost):\d+$/.test(host) ||
    (req.headers.origin && req.headers.origin !== 'http://' + host) ||
    req.headers['sec-fetch-site'] === 'cross-site'
  )
    throw new ApiError(403, '仅允许本机同源访问。')

  const path = req.url?.split('?')[0]
  const method = req.method
  if (path === '/api/health' && method === 'GET') return { ok: true, storage: 'sqlite' }
  if (path === '/api/migrate' && method === 'POST')
    return store.migrate((await readBody(req)) as unknown as LegacyLibrary)
  if (path === '/api/materials/import' && method === 'POST')
    return store.importFromResume((await readBody(req)) as unknown as MaterialBatch)
  if (path === '/api/materials') {
    if (method === 'GET') {
      const filter = new URLSearchParams(req.url?.split('?')[1]).get('kind')
      return store.materials((filter ?? undefined) as MaterialKind | undefined)
    }
    if (method === 'POST') return store.saveMaterial((await readBody(req)).item as Material, 0)
  }
  const material = path?.match(/^\/api\/materials\/([\w-]+)$/)
  if (material && (method === 'PUT' || method === 'DELETE')) {
    const { item, revision } = (await readBody(req)) as { item?: Material; revision?: number }
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1)
      throw new ApiError(400, '需要有效的资料版本号。')
    if (method === 'DELETE') return store.removeMaterial(material[1], revision)
    if (item?.id !== material[1]) throw new ApiError(400, '资料编号不匹配。')
    return store.saveMaterial(item, revision)
  }
  if (path === '/api/resumes') {
    if (method === 'GET') return store.library()
    if (method === 'POST') return store.save((await readBody(req)).doc as Resume, 0)
  }
  if (path === '/api/trash' && method === 'GET') return store.trash()
  const match = path?.match(/^\/api\/(resumes|trash)\/([^/]+)(\/.*)?$/)
  if (!match) throw new ApiError(404, '接口不存在。')
  let id: string
  try {
    id = decodeURIComponent(match[2])
  } catch {
    throw new ApiError(400, '简历编号无效。')
  }
  const trash = match[1] === 'trash'
  const action = match[3] || ''
  const snapshot = action.match(/^\/versions\/(\d+)(\/restore)?$/)
  if (method === 'GET' && !trash) {
    if (!action) return store.get(id)
    if (action === '/versions') return store.versions(id)
    if (snapshot && !snapshot[2]) return store.version(id, Number(snapshot[1]))
  }
  if (method !== 'PUT' && method !== 'DELETE' && method !== 'POST')
    throw new ApiError(405, '不支持此操作。')
  const { doc, revision, note } = (await readBody(req)) as {
    doc?: Resume
    revision?: number
    note?: string
  }
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1)
    throw new ApiError(400, '需要有效的简历版本号。')
  if (trash) {
    if (!action && method === 'DELETE') return store.purge(id, revision)
    if (action === '/restore' && method === 'POST') return store.recover(id, revision)
    throw new ApiError(404, '接口不存在。')
  }
  if (method === 'POST' && action === '/versions') return store.createVersion(id, revision, note ?? '')
  if (method === 'POST' && snapshot?.[2]) return store.restoreVersion(id, revision, Number(snapshot[1]))
  if (action || method === 'POST') throw new ApiError(404, '接口不存在。')
  if (method === 'DELETE') return store.remove(id, revision)
  if (doc?.id !== id) throw new ApiError(400, '简历编号不匹配。')
  return store.save(doc, revision)
}

export async function startApi(path: string, port: number) {
  const store = new ResumeStore(path)
  const http = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    try {
      const result = await route(req, store)
      res.end(JSON.stringify(result))
    } catch (error) {
      res.statusCode = error instanceof ApiError ? error.status : 500
      if (!(error instanceof ApiError))
        console.error('本地数据库操作失败', error instanceof Error ? error.name : '')
      res.end(
        JSON.stringify({
          error:
            error instanceof ApiError ? error.message : '本地数据库操作失败，请检查磁盘空间和写入权限。',
        }),
      )
    }
  })
  try {
    await new Promise<void>((resolve, reject) => {
      http.once('error', reject)
      http.listen(port, '127.0.0.1', () => {
        http.off('error', reject)
        resolve()
      })
    })
  } catch (error) {
    store.close()
    throw error
  }
  const address = http.address()
  if (!address || typeof address === 'string') throw Error('未能启动本地接口。')
  return {
    port: address.port,
    async close() {
      await new Promise<void>((resolve) => http.close(() => resolve()))
      store.close()
    },
  }
}
