import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ResumeStore } from '../server/database.ts'
import { blank, entry, fieldsOf, kinds, section } from '../src/model.ts'
import { backup, restore } from '../src/storage.ts'
import { checkDuplicates, importMaterials, newMaterial, resumeMaterials } from '../src/material.ts'

test('resume import separates the photo, skips empty entries and identifies duplicates by content', (t) => {
  const db = new ResumeStore(':memory:')
  t.after(() => db.close())
  const doc = blank('校招版', 'classic')
  assert.deepEqual(resumeMaterials(doc), [])
  Object.assign(doc.info, { name: '林晓', photo: '/xia.svg' })
  const first = entry({ project: '库存管理', detail: '上线\r\n复盘' })
  const changed = entry({ project: '库存管理', detail: '另一版描述' })
  doc.sections = [
    section(
      'project',
      first,
      entry({ detail: ' 上线\n复盘 ', role: '', project: '库存管理' }),
      changed,
      entry({ detail: '  ' }),
    ),
    { ...section('intern', entry({ company: '出版社' })), visible: false },
    section('work', entry({ company: '出版社' })),
  ]
  db.save(doc, 0)
  const existing = db.saveMaterial({ ...newMaterial('basic', { name: '林晓' }), title: '已改名' }, 0)
  const rows = resumeMaterials(doc)
  assert.deepEqual(
    rows.map((r) => r.kind),
    ['photo', 'basic', 'project', 'project', 'project', 'intern', 'work'],
  )
  assert.deepEqual(
    rows.filter((r) => r.hidden).map((r) => r.kind),
    ['intern'],
  )
  assert.equal('photo' in rows[1].data, false)
  assert.deepEqual(
    checkDuplicates(rows, db.materials()).map((r) => r.duplicate),
    ['', '资料库已有', '', '简历内重复', '', '', ''],
  )
  const batch = { resumeId: doc.id, revision: 1, keys: rows.map((r) => r.id) }
  assert.deepEqual(db.importFromResume(batch), { imported: 5, skipped: 2 })
  assert.deepEqual(db.importFromResume(batch), { imported: 0, skipped: 7 })
  assert.deepEqual(db.materials('basic'), [existing])
  assert.deepEqual(
    db.materials('project').map((p) => p.data),
    [first.data, changed.data],
  )
  const saved = db.materials('project')[0]
  assert.notEqual(saved.id, first.id)
  db.removeMaterial(saved.id, 1)
  assert.deepEqual(db.get(doc.id), { doc, revision: 1 })
  db.remove(doc.id, 1)
  assert.equal(db.materials().length, 5)
  assert.throws(() => db.importFromResume(batch), { status: 404 })
})

test('legacy bullets do not create duplicate materials or leak back into the resume', () => {
  for (const kind of ['work', 'skills']) {
    const doc = blank('复用', 'modern')
    doc.sections = [section(kind)]
    const old = newMaterial(kind)
    old.data.detail = '• 分析数据\r\n● 完成复盘'
    const clean = newMaterial(kind, { detail: '分析数据\n完成复盘' })
    const result = importMaterials(doc, kind, [old, clean])
    assert.equal(result.count, 1)
    assert.equal(result.doc.sections[0].items[0].data.detail, '分析数据\r\n完成复盘')
    assert.equal(checkDuplicates(resumeMaterials(result.doc), [old])[0].duplicate, '资料库已有')
    assert.equal(importMaterials(result.doc, kind, [old]).count, 0)
  }
})

test('resume import rejects malformed or stale selections without writing any rows', (t) => {
  const db = new ResumeStore(':memory:')
  t.after(() => db.close())
  const doc = blank('求职版', 'classic')
  Object.assign(doc.info, { name: '林晓', photo: '/tong.svg' })
  db.save(doc, 0)
  const batch = { resumeId: doc.id, revision: 1, keys: ['basic'] }
  for (const keys of [[], null, 'basic', ['basic', 1], ['basic', 'missing']])
    assert.throws(() => db.importFromResume({ ...batch, keys }), { status: 400 })
  doc.info.name = '更新后的姓名'
  db.save(doc, 1)
  assert.throws(() => db.importFromResume(batch), { status: 409 })
  assert.deepEqual(db.materials(), [])
  assert.deepEqual(db.importFromResume({ ...batch, revision: 2, keys: ['basic', 'basic'] }), {
    imported: 1,
    skipped: 1,
  })
  assert.equal(db.materials()[0].data.name, '更新后的姓名')
  assert.equal(db.materials('photo').length, 0)
})

test('library validates each category, isolates queries and prevents stale writes', (t) => {
  const db = new ResumeStore(':memory:')
  t.after(() => db.close())
  const m = newMaterial('project', { project: '搜索', detail: '一\n二' })
  const saved = db.saveMaterial(m, 0)
  assert.equal(saved.revision, 1)
  assert.deepEqual(db.saveMaterial(m, 0), saved)
  db.saveMaterial(newMaterial('photo', { photo: '/xia.svg' }), 0)
  assert.deepEqual(db.materials('project'), [saved])
  assert.equal(db.list().length, 0)
  const second = db.saveMaterial({ ...saved, title: '版本二' }, 1)
  assert.equal(second.revision, 2)
  assert.throws(() => db.saveMaterial({ ...m, title: '冲突' }, 1), { status: 409 })
  assert.throws(() => db.removeMaterial(m.id, 1), { status: 409 })
  assert.throws(() => db.materials('bad'), { status: 400 })
  for (const invalid of [
    newMaterial('photo', { photo: 'https://example.com/img' }),
    newMaterial('basic', { photo: '/xia.svg' }),
    newMaterial('unknown', { detail: 'xx' }),
    newMaterial('intern', { project: '字段错误' }),
    newMaterial('skills', { detail: '  ' }),
    newMaterial('work', { start: 'x'.repeat(25) }),
    newMaterial('basic', { name: 'x'.repeat(49) }),
  ])
    assert.throws(() => db.saveMaterial(invalid, 0), { status: 400 })
  db.removeMaterial(m.id, 2)
  assert.throws(() => db.saveMaterial(second, 2), { status: 409 })
  assert.equal(db.materials().length, 1)
})

test('all modules round trip, append without overwriting, and stay independent', () => {
  for (const kind of kinds) {
    const source = blank('测试', 'classic')
    source.sections = [section(kind, entry({ detail: '保留' }))]
    const data = Object.fromEntries(Object.keys(fieldsOf(kind)).map((k) => [k, k + '内容']))
    const one = newMaterial(kind, data)
    const two = newMaterial(kind, { detail: '另一条' })
    const imported = importMaterials(source, kind, [
      one,
      one,
      newMaterial('photo', { photo: '/xia.svg' }),
      two,
    ])
    assert.equal(imported.count, 2)
    const { doc } = imported
    assert.deepEqual(restore(backup(doc)), doc)
    assert.equal(importMaterials(doc, kind, [one, two]).count, 0)
    const items = doc.sections[0].items
    if (['skills', 'summary'].includes(kind)) {
      assert.equal(items.length, 1)
      assert.equal(items[0].data.detail, '保留\ndetail内容\n另一条')
    } else {
      assert.deepEqual(items[1].data, data)
      assert.notEqual(items[1].id, one.id)
      one.data.detail = '变更'
      assert.equal(items[1].data.detail, 'detail内容')
    }
    assert.equal(source.sections[0].items.length, 1)
    assert.equal(source.sections[0].items[0].data.detail, '保留')
  }
})

test('only populated values can overwrite profile fields and only when opted in', () => {
  const doc = blank('信息', 'classic')
  Object.assign(doc.info, { name: '原姓名', phone: '123', photo: '/tong.svg' })
  const basic = newMaterial('basic', { name: '新姓名', phone: '', email: 'a@example.com' })
  const { doc: merged } = importMaterials(doc, 'basic', [basic])
  assert.equal(merged.info.name, '原姓名')
  assert.equal(merged.info.email, 'a@example.com')
  const { doc: replaced } = importMaterials(merged, 'basic', [basic], true)
  assert.equal(replaced.info.name, '新姓名')
  assert.equal(replaced.info.phone, '123')
  assert.equal(replaced.info.photo, '/tong.svg')
  const photo = newMaterial('photo', { photo: '/xia.svg' })
  const { doc: updated } = importMaterials(replaced, 'photo', [photo])
  assert.deepEqual(updated.info, { ...replaced.info, photo: '/xia.svg' })
})
