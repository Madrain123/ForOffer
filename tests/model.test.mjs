import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  blank,
  detailText,
  filterDocs,
  hasContent,
  entry,
  move,
  section,
  toggleSection,
  uniqueTitle,
} from '../src/model.ts'
import { examples, gallerySample } from '../src/examples.ts'
import { backup, restore, readLegacy, prefix } from '../src/storage.ts'
import { fitOnePage } from '../src/fit.ts'

test('a new resume is empty and toggling preserves hidden entries', () => {
  const d = blank('社招', 'classic')
  assert.equal(hasContent(d), false)
  d.sections = toggleSection(d.sections, 'education')
  assert.equal(hasContent(d), false)
  d.sections[0].items[0].data.school = '北京大学'
  const original = structuredClone(d)
  d.sections = toggleSection(d.sections, 'education')
  assert.equal(hasContent(d), false)
  d.sections = toggleSection(d.sections, 'education')
  assert.equal(hasContent(d), true)
  assert.deepEqual(d, original)
})

test('reordering, search, duplicate names and starred filter', () => {
  const a = blank('测试', 'classic'),
    b = blank('前端', 'elegant')
  a.info.job = 'UI 设计师'
  a.starred = true
  const docs = [a, b]
  assert.deepEqual(filterDocs(docs, ' ui ', 'name', true), [a])
  assert.deepEqual(filterDocs(docs, '前端', 'name', true), [])
  assert.deepEqual(move(docs, 0, 1), [b, a])
  assert.deepEqual(docs, [a, b])
  assert.equal(uniqueTitle(docs, '测试'), '测试 (2)')
})

test('JSON backup round trip, reject remote photos, invalid templates and duplicate sections', () => {
  const d = blank('测试', 'classic')
  d.sections = [section('work', entry({ company: '测试公司', detail: '一行\n二行' }))]
  assert.deepEqual(restore(backup(d)), d)
  for (const variant of [
    { ...d, info: { ...d.info, photo: 'https://example.com/test.png' } },
    { ...d, layout: { ...d.layout, template: 'invalid' } },
    { ...d, sections: [...d.sections, ...d.sections] },
    { ...d, layout: { ...d.layout, margin: -1 } },
  ])
    assert.throws(() => restore(backup(variant)))
  assert.throws(() => restore('{}'))
})

test('description rows store text independently of the template and keep user numbering', () => {
  const old =
    '  •  需求分析 · 版本规划\r\n●交付上线\n\n◦ 新增功能\n- 团队协作\n* 文档维护\n1. 跟进\n-10% 成本\n.NET 8'
  const text = '需求分析 · 版本规划\r\n交付上线\n\n新增功能\n团队协作\n文档维护\n1. 跟进\n-10% 成本\n.NET 8'
  assert.equal(detailText(old), text)
  assert.equal(detailText(text), text)
  assert.equal(detailText('•\n• • 项目中 • 保留符号'), '\n项目中 • 保留符号')
  const doc = blank('• 标题不变', 'classic')
  doc.sections = [section('project', entry({ project: '• 项目名称' }))]
  doc.sections[0].items[0].data.detail = old
  const legacy = JSON.stringify({ format: 'foroffer/resume/1', doc })
  const clean = restore(legacy)
  assert.equal(clean.sections[0].items[0].data.detail, text)
  assert.equal(clean.sections[0].items[0].data.project, '• 项目名称')
  assert.equal(clean.title, doc.title)
  assert.equal(JSON.parse(backup(doc)).doc.sections[0].items[0].data.detail, text)
  assert.equal(doc.sections[0].items[0].data.detail, old)
  for (const sample of [...examples(), gallerySample()]) {
    for (const section of sample.sections)
      for (const { data } of section.items) assert.doesNotMatch(data.detail ?? '', /^\s*•/m)
  }
})

test('legacy scan is read-only and ignores unrelated data', () => {
  const storage = Object.freeze({
    'foroffer:v1:initialized': 'yes',
    [prefix + 'bad']: '!broken',
    other: 'private',
    getItem(key) {
      return this[key] ?? null
    },
  })
  assert.deepEqual(readLegacy(storage), {
    initialized: true,
    records: [{ key: prefix + 'bad', value: '!broken' }],
  })
})

test('old layout data still works and new presentation preferences survive JSON export', () => {
  const doc = blank('版本兼容', 'classic')
  delete doc.layout.autoFit
  delete doc.layout.headingScale
  assert.deepEqual(restore(backup(doc)), doc)
  Object.assign(doc.layout, { template: 'timeline', autoFit: true, headingScale: 1.35, font: 'fang' })
  assert.deepEqual(restore(backup(doc)), doc)
  for (const invalid of [{ autoFit: 1 }, { headingScale: 0 }, { headingScale: 2 }, { font: 'other' }]) {
    assert.throws(() => restore(backup({ ...doc, layout: { ...doc.layout, ...invalid } })))
  }
})

test('fit search respects the readability floor and returns the largest fitting settings', () => {
  assert.equal(
    fitOnePage(() => false),
    undefined,
  )
  assert.equal(fitOnePage(() => true).size, 16)
  assert.equal(fitOnePage((m) => m.size <= 14).size, 14)
  assert.equal(fitOnePage((m) => m.size <= 12).size, 12)
  assert.equal(
    fitOnePage((m) => m.size < 12),
    undefined,
  )
})
