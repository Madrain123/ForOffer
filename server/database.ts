import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { checkResume, prefix, type LegacyLibrary } from '../src/storage.ts'
import { examples } from '../src/examples.ts'
import type { Resume } from '../src/model.ts'
import {
  checkDuplicates,
  materialKinds,
  resumeMaterials,
  validMaterial,
  type BatchResult,
  type Material,
  type MaterialBatch,
  type MaterialKind,
  type SavedMaterial,
} from '../src/material.ts'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function validate(doc: Resume) {
  try {
    return checkResume(doc)
  } catch {
    throw new ApiError(400, '简历数据不完整或格式不正确。')
  }
}

type Row = { content: string; revision: number; trashed_at?: number | null }
function decode(row: Row) {
  return { doc: checkResume(JSON.parse(row.content)), revision: row.revision }
}

export class ResumeStore {
  private db: DatabaseSync

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA busy_timeout=5000;
      PRAGMA synchronous=FULL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS resumes (
        id TEXT PRIMARY KEY,
        content TEXT NOT NULL CHECK (json_valid(content)),
        trashed_at INTEGER,
        revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS resume_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        resume_id TEXT NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL,
        content TEXT NOT NULL CHECK (json_valid(content)),
        kind TEXT NOT NULL CHECK (kind IN ('auto','manual','restore')),
        note TEXT NOT NULL,
        created INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS version_lookup ON resume_versions(resume_id, id DESC);
      CREATE TABLE IF NOT EXISTS materials (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        data TEXT NOT NULL CHECK (json_valid(data)),
        edited INTEGER NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY, value TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS legacy_imports (
        fingerprint TEXT PRIMARY KEY,
        target_id TEXT,
        recovery_json TEXT,
        imported_at INTEGER NOT NULL,
        CHECK ((target_id IS NULL) != (recovery_json IS NULL))
      ) STRICT;
    `)
    if (
      !this.db
        .prepare('PRAGMA table_info(resumes)')
        .all()
        .some((col) => col.name === 'trashed_at')
    )
      this.db.exec('ALTER TABLE resumes ADD COLUMN trashed_at INTEGER')
  }

  close() {
    this.db.close()
  }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private row(id: string) {
    return this.db.prepare('SELECT content, revision, trashed_at FROM resumes WHERE id=?').get(id) as
      | Row
      | undefined
  }
  get(id: string) {
    const row = this.row(id)
    if (!row || row.trashed_at != null) throw new ApiError(404, '这份简历已被删除。')
    return decode(row)
  }
  list() {
    const rows = this.db
      .prepare('SELECT content, revision FROM resumes WHERE trashed_at IS NULL ORDER BY rowid')
      .all() as Row[]
    return rows.map(decode)
  }
  private initialized() {
    return !!this.db.prepare("SELECT 1 FROM settings WHERE key='initialized'").get()
  }

  library() {
    const imports = this.db
      .prepare('SELECT fingerprint, target_id IS NULL AS invalid FROM legacy_imports')
      .all()
    return {
      entries: this.list(),
      initialized: this.initialized(),
      imports: Object.fromEntries(
        imports.map((row) => [String(row.fingerprint), row.invalid ? 'invalid' : 'ok']),
      ),
    }
  }
  private insert(id: string, content: string) {
    this.db.prepare('INSERT INTO resumes(id,content) VALUES(?,?)').run(id, content)
  }
  private markInitialized() {
    this.db.exec("INSERT OR IGNORE INTO settings(key,value) VALUES('initialized','yes')")
  }
  save(doc: Resume, revision: number) {
    validate(doc)
    const content = JSON.stringify(doc)
    return this.transaction(() => {
      const current = this.row(doc.id)
      if (current?.trashed_at != null) throw new ApiError(409, '这份简历已移到回收站。')
      // A request may have committed just before the local server disconnected.
      if (current?.content === content) return { revision: current.revision }
      if (current) {
        if (current.revision !== revision) throw new ApiError(409, '这份简历已在其他页面更新。')
        const old = decode(current).doc
        if (
          old.title !== doc.title ||
          JSON.stringify([old.info, old.sections, old.layout]) !==
            JSON.stringify([doc.info, doc.sections, doc.layout])
        )
          this.snapshot(doc.id, current, 'auto', '')
        this.db.prepare('UPDATE resumes SET content=?, revision=revision+1 WHERE id=?').run(content, doc.id)
      } else {
        if (revision !== 0) throw new ApiError(409, '这份简历已在其他页面删除。')
        this.insert(doc.id, content)
        this.markInitialized()
      }
      return { revision: revision + 1 }
    })
  }
  remove(id: string, revision: number) {
    return this.transaction(() => {
      const result = this.db
        .prepare(
          'UPDATE resumes SET trashed_at=?,revision=revision+1 WHERE id=? AND revision=? AND trashed_at IS NULL',
        )
        .run(Date.now(), id, revision)
      if (!result.changes) {
        const current = this.row(id)
        if (current && current.trashed_at == null)
          throw new ApiError(409, '这份简历有更新，请刷新后再删除。')
      }
      return { deleted: true }
    })
  }

  trash() {
    const rows = this.db
      .prepare(
        'SELECT content,revision,trashed_at FROM resumes WHERE trashed_at IS NOT NULL ORDER BY trashed_at DESC',
      )
      .all() as Row[]
    return rows.map((row) => ({ ...decode(row), deletedAt: row.trashed_at }))
  }
  recover(id: string, revision: number) {
    return this.transaction(() => {
      const result = this.db
        .prepare(
          'UPDATE resumes SET trashed_at=NULL, revision=revision+1 WHERE id=? AND revision=? AND trashed_at IS NOT NULL',
        )
        .run(id, revision)
      if (!result.changes) throw new ApiError(409, '回收站已变化，请刷新后重试。')
      return this.get(id)
    })
  }
  purge(id: string, revision: number) {
    return this.transaction(() => {
      const result = this.db
        .prepare('DELETE FROM resumes WHERE id=? AND revision=? AND trashed_at IS NOT NULL')
        .run(id, revision)
      if (!result.changes) throw new ApiError(409, '回收站已变化，请刷新后重试。')
      return { deleted: true }
    })
  }

  private snapshot(id: string, current: Row, kind: 'auto' | 'manual' | 'restore', note: string) {
    const now = Date.now()
    // Keep one undo point per minute of continuous editing, independent of typing speed.
    if (kind === 'auto') {
      const last = this.db
        .prepare(
          'SELECT created,revision,kind FROM resume_versions WHERE resume_id=? ORDER BY id DESC LIMIT 1',
        )
        .get(id)
      if (
        last &&
        (last.revision === current.revision || (last.kind === 'auto' && now - Number(last.created) < 60000))
      )
        return
    }
    this.db
      .prepare(
        'INSERT INTO resume_versions(resume_id,revision,content,kind,note,created) VALUES(?,?,?,?,?,?)',
      )
      .run(id, current.revision, current.content, kind, note, now)
    if (kind === 'auto')
      this.db
        .prepare(
          `DELETE FROM resume_versions WHERE id IN (
      SELECT id FROM resume_versions WHERE resume_id=? AND kind='auto' ORDER BY id DESC LIMIT -1 OFFSET 30
    )`,
        )
        .run(id)
  }
  versions(id: string) {
    const { revision } = this.get(id)
    const items = this.db
      .prepare(
        'SELECT id, revision, kind, created, note FROM resume_versions WHERE resume_id=? ORDER BY id DESC',
      )
      .all(id)
    return { revision, items }
  }
  version(id: string, versionId: number) {
    this.get(id)
    const row = this.db
      .prepare('SELECT content,revision FROM resume_versions WHERE resume_id=? AND id=?')
      .get(id, versionId) as Row | undefined
    if (!row) throw new ApiError(404, '找不到这个版本，请重新打开版本历史。')
    return decode(row).doc
  }
  private checkedRow(id: string, revision: number) {
    const current = this.row(id)
    if (!current || current.trashed_at != null || revision !== current.revision)
      throw new ApiError(409, '简历已更改或已删除，请刷新后重试。')
    return current
  }
  createVersion(id: string, revision: number, note: unknown) {
    if (typeof note !== 'string' || note.length > 120) throw new ApiError(400, '版本备注最多 120 个字符。')
    return this.transaction(() => {
      this.snapshot(id, this.checkedRow(id, revision), 'manual', note.trim())
      return this.versions(id)
    })
  }
  restoreVersion(id: string, revision: number, versionId: number) {
    return this.transaction(() => {
      const current = this.checkedRow(id, revision)
      const doc = this.version(id, versionId)
      this.snapshot(id, current, 'restore', '')
      doc.edited = Date.now()
      doc.starred = decode(current).doc.starred
      doc.example = false
      this.db
        .prepare('UPDATE resumes SET content=?,revision=revision+1 WHERE id=?')
        .run(JSON.stringify(doc), id)
      return { doc, revision: revision + 1 }
    })
  }

  materials(kind?: MaterialKind): SavedMaterial[] {
    if (kind !== undefined && !materialKinds.includes(kind)) throw new ApiError(400, '未知的资料类型。')
    const rows = this.db
      .prepare(
        'SELECT * FROM materials' + (kind ? ' WHERE kind=?' : '') + ' ORDER BY edited DESC, rowid DESC',
      )
      .all(...(kind ? [kind] : []))
    return rows.map((row) => ({ ...row, data: JSON.parse(String(row.data)) }) as SavedMaterial)
  }

  private insertMaterial({ id, kind, title, data }: Material, edited: number) {
    this.db
      .prepare('INSERT INTO materials(id,kind,title,data,edited) VALUES(?,?,?,?,?)')
      .run(id, kind, title, JSON.stringify(data), edited)
  }

  importFromResume({ resumeId, revision, keys }: MaterialBatch): BatchResult {
    if (typeof resumeId !== 'string' || !resumeId || !Number.isSafeInteger(revision) || revision < 1)
      throw new ApiError(400, '请选择有效的简历。')
    if (!Array.isArray(keys) || !keys.length || !keys.every((key) => typeof key === 'string'))
      throw new ApiError(400, '请勾选要导入的资料。')

    return this.transaction(() => {
      const source = this.get(resumeId)
      if (source.revision !== revision) throw new ApiError(409, '简历已更新，请重新打开导入窗口。')
      const requested = new Set(keys)
      const chosen = resumeMaterials(source.doc).filter((item) => requested.has(item.id))
      if (chosen.length !== requested.size) throw new ApiError(400, '简历中找不到所选资料。')

      // Recheck inside the write transaction, including imports from other tabs.
      const fresh = checkDuplicates(chosen, this.materials()).filter((row) => !row.duplicate)
      const edited = Date.now()
      // Materials are listed newest first, with descending rowid for ties.
      for (const { item } of fresh.reverse()) {
        const copy = { id: randomUUID(), kind: item.kind, title: item.title, data: item.data }
        if (!validMaterial(copy)) throw new ApiError(400, '资料内容为空或与模块不匹配。')
        this.insertMaterial(copy, edited)
      }
      return { imported: fresh.length, skipped: keys.length - fresh.length }
    })
  }

  saveMaterial(item: Material, revision: number): SavedMaterial {
    if (!validMaterial(item)) throw new ApiError(400, '资料内容为空或与模块不匹配。')
    const { id, kind, title, data } = item
    const raw = JSON.stringify(data)
    return this.transaction(() => {
      const old = this.db.prepare('SELECT * FROM materials WHERE id=?').get(id)
      if (old && old.kind === kind && old.title === title && old.data === raw) {
        return { id, kind, title, data, edited: Number(old.edited), revision: Number(old.revision) }
      }
      if (old ? old.revision !== revision || old.kind !== kind : revision !== 0)
        throw new ApiError(409, '这条资料已更改或删除，请刷新资料库。')
      const edited = Date.now()
      if (old) {
        this.db
          .prepare('UPDATE materials SET title=?, data=?, edited=?, revision=revision+1 WHERE id=?')
          .run(title, raw, edited, id)
      } else {
        this.insertMaterial(item, edited)
      }
      return { id, kind, title, data, edited, revision: revision + 1 }
    })
  }

  removeMaterial(id: string, revision: number) {
    return this.transaction(() => {
      const result = this.db.prepare('DELETE FROM materials WHERE id=? AND revision=?').run(id, revision)
      if (!result.changes && this.db.prepare('SELECT 1 FROM materials WHERE id=?').get(id))
        throw new ApiError(409, '这条资料已更新，请刷新后再删除。')
      return { deleted: true }
    })
  }

  // A receipt survives deletion of the destination. Reopening the old browser
  // must never resurrect a resume or overwrite changes made since migration.
  migrate(legacy: LegacyLibrary) {
    if (typeof legacy?.initialized !== 'boolean' || !Array.isArray(legacy.records))
      throw new ApiError(400, '旧版简历列表格式不正确。')
    return this.transaction(() => {
      const seen = this.db.prepare('SELECT target_id FROM legacy_imports WHERE fingerprint=?')
      const record = this.db.prepare(
        'INSERT INTO legacy_imports(fingerprint,target_id,recovery_json,imported_at) VALUES(?,?,?,?)',
      )
      const stats = { imported: 0, copies: 0, skipped: 0, invalid: 0 }
      for (const item of legacy.records) {
        if (typeof item?.key !== 'string' || !item.key.startsWith(prefix) || typeof item.value !== 'string')
          throw new ApiError(400, '旧版存储键或内容无效。')
        const { key, value } = item
        const signature = JSON.stringify([key, value])
        const fingerprint = createHash('sha256').update(signature).digest('hex')
        const receipt = seen.get(fingerprint)
        if (receipt) {
          if (receipt.target_id === null) stats.invalid++
          else stats.skipped++
          continue
        }
        let doc: Resume
        try {
          doc = checkResume(JSON.parse(value))
          if (prefix + doc.id !== key) throw Error('key mismatch')
        } catch {
          // Store even malformed input verbatim for later recovery.
          record.run(fingerprint, null, signature, Date.now())
          stats.invalid++
          continue
        }

        const current = this.row(doc.id)
        let target = doc.id
        let content = value
        if (current && JSON.stringify(JSON.parse(current.content)) === JSON.stringify(doc)) {
          stats.skipped++
        } else {
          if (current) {
            target = randomUUID()
            content = JSON.stringify({ ...doc, id: target })
            stats.copies++
          }
          this.insert(target, content)
          if (this.row(target)?.content !== content) throw Error('Migration verification failed')
          stats.imported++
        }
        record.run(fingerprint, target, null, Date.now())
      }
      const first = !this.initialized()
      if (
        first &&
        !legacy.initialized &&
        !legacy.records.length &&
        !this.db.prepare('SELECT 1 FROM resumes LIMIT 1').get()
      ) {
        for (const doc of examples()) this.insert(doc.id, JSON.stringify(doc))
      }
      this.markInitialized()
      return { stats, entries: this.list() }
    })
  }
}
