import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { ResumeStore } from '../server/database.ts'
import { blank, entry, section } from '../src/model.ts'
import { prefix } from '../src/storage.ts'
import { newMaterial } from '../src/material.ts'

const empty = { initialized: false, records: [] }
const legacy = (doc) => ({ key: prefix + doc.id, value: JSON.stringify(doc, null, 2) })
test('migration verifies original data, survives restart, never replays edits or deletes', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'foroffer-db-'))
  const path = join(dir, 'test.db')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const doc = blank('测试 · é ✨', 'modern')
  doc.info.photo = 'data:image/png;base64,AA=='
  doc.starred = true
  doc.layout.margin = 38
  doc.sections = [
    { ...section('project', entry({ detail: 'a\nb' }), entry({ detail: '📝' })), visible: false },
    section('skills'),
  ]
  const records = [legacy(doc), { key: prefix + 'bad', value: 'bad JSON\0' }]
  const payload = { initialized: true, records }
  let db = new ResumeStore(path)
  const result = db.migrate(payload)
  assert.deepEqual(result.entries, [{ doc, revision: 1 }])
  assert.deepEqual(result.stats, { imported: 1, copies: 0, invalid: 1, skipped: 0 })
  const material = db.saveMaterial(newMaterial('project', { project: '本地项目', detail: '保留原文' }), 0)
  db.close()
  const raw = new DatabaseSync(path, { readOnly: true })
  assert.equal(raw.prepare('SELECT content FROM resumes').get().content, records[0].value)
  assert.deepEqual(
    JSON.parse(
      raw.prepare('SELECT recovery_json FROM legacy_imports WHERE target_id IS NULL').get().recovery_json,
    ),
    [records[1].key, records[1].value],
  )
  raw.close()
  db = new ResumeStore(path)
  try {
    assert.deepEqual(db.materials(), [material])
    const changed = { ...doc, title: '第二版' }
    assert.deepEqual(db.save(changed, 1), { revision: 2 })
    assert.deepEqual(db.save(changed, 1), { revision: 2 })
    assert.deepEqual(db.migrate(payload).entries, [{ doc: changed, revision: 2 }])
    assert.throws(() => db.save(doc, 1), { status: 409 })
    assert.throws(() => db.remove(doc.id, 1), { status: 409 })
    db.remove(doc.id, 2)
    assert.throws(() => db.save(changed, 2), { status: 409 })
    assert.deepEqual(db.migrate(payload).entries, [])
    assert.deepEqual(db.migrate(empty).entries, [])
  } finally {
    db.close()
  }
})
test('an old empty library stays empty, examples only seeded once on fresh start', () => {
  const db = new ResumeStore(':memory:')
  assert.deepEqual(db.migrate({ ...empty, initialized: true }).entries, [])
  assert.deepEqual(db.migrate(empty).entries, [])
  db.close()
  const fresh = new ResumeStore(':memory:')
  const { entries } = fresh.migrate(empty)
  assert.equal(entries.length, 3)
  assert.deepEqual(fresh.migrate(empty).entries, entries)
  for (const { doc, revision } of entries) fresh.remove(doc.id, revision)
  assert.deepEqual(fresh.migrate(empty).entries, [])
  fresh.close()
})
test('failed batch rolls back and conflicts are preserved as separate copies exactly once', () => {
  const db = new ResumeStore(':memory:')
  const doc = blank('原版', 'classic')
  const first = legacy(doc)
  assert.throws(() => db.migrate({ initialized: true, records: [first, { key: 'foreign', value: '1' }] }), {
    status: 400,
  })
  assert.deepEqual(db.list(), [])
  const changed = { ...doc, title: '另一浏览器版本' }
  const group = { initialized: true, records: [first, legacy(changed)] }
  const result = db.migrate(group)
  assert.equal(result.stats.copies, 1)
  assert.equal(result.entries.length, 2)
  assert.deepEqual(result.entries[0].doc, doc)
  assert.notEqual(result.entries[1].doc.id, doc.id)
  assert.deepEqual({ ...result.entries[1].doc, id: doc.id }, changed)
  assert.deepEqual(db.migrate(group).entries, result.entries)
  db.close()
})
