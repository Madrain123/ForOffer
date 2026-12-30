import type { Resume } from './model.ts'
import type { BatchResult, Material, MaterialBatch, MaterialKind, SavedMaterial } from './material.ts'
import { parseStoredData, readLegacy, type LegacyLibrary } from './storage.ts'

export type SavedResume = { doc: Resume; revision: number }
type Entry = SavedResume
export type Trashed = SavedResume & { deletedAt: number }
export type Snapshot = {
  id: number
  revision: number
  kind: 'manual' | 'auto' | 'restore'
  created: number
  note: string
}
export type Versions = { revision: number; items: Snapshot[] }
interface Library {
  entries: Entry[]
  initialized: boolean
  imports: Record<string, 'ok' | 'invalid'>
}
interface Migration {
  stats: { imported: number; copies: number; invalid: number; skipped: number }
  entries: Entry[]
}

async function request<T>(path: string, method = 'GET', payload?: unknown): Promise<T> {
  const body = payload === undefined ? undefined : JSON.stringify(payload)
  const response = await fetch('/api/' + path, {
    method,
    body,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw Error('无法连接本地服务，请检查后端是否已启动。')
  })
  const data = await response
    .text()
    .then(parseStoredData)
    .catch(() => {
      throw Error('本地服务没有正常响应，请检查后端是否已启动。')
    })
  if (!response.ok) throw Error(data.error || '本地数据库操作失败。')
  return data
}

const versionsPath = (id: string) => 'resumes/' + encodeURIComponent(id) + '/versions'
export const resumeApi = {
  versions: (id: string) => request<Versions>(versionsPath(id)),
  version: (id: string, versionId: number) => request<Resume>(versionsPath(id) + '/' + versionId),
  createVersion: (id: string, revision: number, note: string) =>
    request<Versions>(versionsPath(id), 'POST', { revision, note }),
  restoreVersion: (id: string, revision: number, versionId: number) =>
    request<SavedResume>(versionsPath(id) + '/' + versionId + '/restore', 'POST', { revision }),
  trash: () => request<Trashed[]>('trash'),
  recover: ({ doc, revision }: Trashed) =>
    request<SavedResume>('trash/' + encodeURIComponent(doc.id) + '/restore', 'POST', { revision }),
  purge: ({ doc, revision }: Trashed) =>
    request('trash/' + encodeURIComponent(doc.id), 'DELETE', { revision }),
}

export const materialsApi = {
  async sources() {
    const { entries } = await request<Library>('resumes')
    return entries.sort((a, b) => b.doc.edited - a.doc.edited)
  },
  importFromResume(batch: MaterialBatch) {
    return request<BatchResult>('materials/import', 'POST', batch)
  },
  list(kind?: MaterialKind) {
    return request<SavedMaterial[]>('materials' + (kind ? '?kind=' + kind : ''))
  },
  save(item: Material, revision?: number) {
    return revision
      ? request<SavedMaterial>('materials/' + item.id, 'PUT', { item, revision })
      : request<SavedMaterial>('materials', 'POST', { item })
  },
  remove({ id, revision }: SavedMaterial) {
    return request('materials/' + id, 'DELETE', { revision })
  },
}

// Match server-side receipts locally. Only previously unseen browser records
// leave localStorage, even when a migrated document has since been deleted.
async function fingerprint({ key, value }: LegacyLibrary['records'][number]) {
  const bytes = new TextEncoder().encode(JSON.stringify([key, value]))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function loadLibrary() {
  const library = await request<Library>('resumes')
  let legacy: LegacyLibrary
  try {
    legacy = readLegacy(window.localStorage)
  } catch {
    return {
      entries: library.entries,
      notice: '',
      warning: '无法读取旧浏览器数据。请允许网站存储后刷新以完成迁移。',
    }
  }
  const records = []
  let invalid = 0
  for (const item of legacy.records) {
    const result = library.imports[await fingerprint(item)]
    if (!result) records.push(item)
    else if (result === 'invalid') invalid++
  }
  const { entries, stats } =
    records.length || !library.initialized
      ? await request<Migration>('migrate', 'POST', { initialized: legacy.initialized, records })
      : { entries: library.entries, stats: { imported: 0, copies: 0, invalid: 0 } }
  invalid += stats.invalid
  const notice = stats.imported
    ? '已迁移 ' +
      stats.imported +
      ' 份简历到 SQLite' +
      (stats.copies ? '，其中 ' + stats.copies + ' 份已另存为副本' : '')
    : ''
  const warning = invalid ? '有 ' + invalid + ' 条旧记录无法解析，已在浏览器和 SQLite 中保留原文。' : ''
  return { entries, notice, warning }
}

export type LibraryState = Awaited<ReturnType<typeof loadLibrary>>
export type SaveStatus = 'saving' | 'saved' | 'failed'
type Listener = (id: string, state: SaveStatus, error?: string) => void

// Only one request per document can be in flight. While it runs, keep the newest
// edit queued. On disconnect retry the exact unconfirmed write before newer edits.
export class SaveQueue {
  private revisions: Map<string, number>
  private latest = new Map<string, Resume>()
  private sending = new Map<string, Resume>()
  private active = new Map<string, Promise<void>>()
  private notify: Listener
  constructor(entries: Entry[], notify: Listener) {
    this.revisions = new Map(entries.map(({ doc, revision }) => [doc.id, revision]))
    this.notify = notify
  }
  enqueue(doc: Resume) {
    this.latest.set(doc.id, doc)
    void this.flush(doc.id)
  }
  retry() {
    for (const id of this.latest.keys()) void this.flush(id)
  }
  private flush(id: string) {
    const running = this.active.get(id)
    if (running) return running
    this.notify(id, 'saving')
    const job = this.write(id)
      .then(() => {
        this.notify(id, 'saved')
      })
      .catch((error: Error) => {
        this.notify(id, 'failed', error.message)
      })
      .finally(() => this.active.delete(id))
    this.active.set(id, job)
    return job
  }
  private async write(id: string) {
    while (this.latest.has(id)) {
      const doc = this.sending.get(id) ?? this.latest.get(id)!
      this.sending.set(id, doc)
      const revision = this.revisions.get(id)
      const result = revision
        ? await request<{ revision: number }>('resumes/' + encodeURIComponent(id), 'PUT', { doc, revision })
        : await request<{ revision: number }>('resumes', 'POST', { doc })
      this.revisions.set(id, result.revision)
      this.sending.delete(id)
      if (this.latest.get(id) === doc) this.latest.delete(id)
    }
  }
  adopt({ doc, revision }: SavedResume) {
    this.revisions.set(doc.id, revision)
  }
  async ready(id: string) {
    await this.active.get(id)
    if (this.latest.has(id)) throw Error('请先处理尚未保存的更改。')
    return this.revisions.get(id)
  }
  async remove(id: string) {
    const revision = await this.ready(id)
    await request('resumes/' + encodeURIComponent(id), 'DELETE', { revision })
    this.revisions.delete(id)
  }
}
