import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { ResumeStore } from '../server/database.ts'
import { blank, section, entry } from '../src/model.ts'
import { checkResume } from '../src/storage.ts'
import { parseResumeText, pageText } from '../src/pdfResume.ts'

test('an existing database upgrades without rewriting documents, and trash survives a restart', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'foroffer-upgrade-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'existing.db')
  const doc = blank('投递版', 'banner')
  doc.info.name = '李宁'
  doc.info.photo = '/xia.svg'
  doc.sections = [{ ...section('work', entry({ company: '公司' })), visible: false }]
  const old = new DatabaseSync(path)
  old.exec(
    'CREATE TABLE resumes(id TEXT PRIMARY KEY,content TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1) STRICT',
  )
  old.prepare('INSERT INTO resumes VALUES (?,?,?)').run(doc.id, JSON.stringify(doc), 6)
  old.close()
  let db = new ResumeStore(path)
  assert.deepEqual(db.get(doc.id), { doc, revision: 6 })
  db.createVersion(doc.id, 6, '定稿')
  assert.throws(() => db.purge(doc.id, 6), { status: 409 })
  db.remove(doc.id, 6)
  assert.deepEqual(db.list(), [])
  assert.throws(() => db.get(doc.id), { status: 404 })
  assert.throws(() => db.save(doc, 6), { status: 409 })
  assert.throws(() => db.importFromResume({ resumeId: doc.id, revision: 6, keys: ['photo'] }), {
    status: 404,
  })
  db.close()
  db = new ResumeStore(path)
  try {
    const [deleted] = db.trash()
    assert.deepEqual(deleted.doc, doc)
    assert.equal(deleted.revision, 7)
    assert.throws(() => db.recover(doc.id, 6), { status: 409 })
    assert.deepEqual(db.recover(doc.id, 7), { doc, revision: 8 })
    assert.equal(db.versions(doc.id).items[0].note, '定稿')
    db.remove(doc.id, 8)
    assert.throws(() => db.purge(doc.id, 7), { status: 409 })
    db.purge(doc.id, 9)
    assert.deepEqual(db.trash(), [])
    assert.throws(() => db.recover(doc.id, 9), { status: 409 })
  } finally {
    db.close()
  }
  const raw = new DatabaseSync(path, { readOnly: true })
  assert.equal(raw.prepare('SELECT count(*) AS n FROM resume_versions').get().n, 0)
  raw.close()
})

test('snapshots merge typing, ignore stars, require current revision and retain a restore point', (t) => {
  const db = new ResumeStore(':memory:')
  t.after(() => db.close())
  const doc = blank('初稿', 'classic')
  doc.info.name = '原名'
  const id = doc.id
  db.save(doc, 0)
  const another = blank('另一份', 'classic')
  db.save(another, 0)
  const starred = { ...doc, starred: true }
  db.save(starred, 1)
  assert.deepEqual(db.versions(id).items, [])
  const updated = { ...starred, title: '新标题' }
  db.save(updated, 2)
  const next = { ...updated, info: { ...doc.info, name: '修改后的姓名' } }
  db.save(next, 3)
  const [first] = db.versions(id).items
  assert.equal(first.kind, 'auto')
  assert.equal(db.versions(id).items.length, 1)
  assert.deepEqual(db.version(id, first.id), starred)
  assert.throws(() => db.version(another.id, first.id), { status: 404 })
  assert.throws(() => db.createVersion(id, 1, '过时'), { status: 409 })
  assert.throws(() => db.createVersion(id, 4, 'X'.repeat(121)), { status: 400 })
  const result = db.createVersion(id, 4, '  投递  ')
  assert.equal(result.items[0].note, '投递')
  assert.throws(() => db.restoreVersion(id, 3, first.id), { status: 409 })
  assert.throws(() => db.restoreVersion(id, 4, 999), { status: 404 })
  assert.equal(db.versions(id).items.length, 2)
  const restored = db.restoreVersion(id, 4, first.id)
  assert.equal(restored.revision, 5)
  assert.equal(restored.doc.info.name, '原名')
  assert.equal(restored.doc.starred, true)
  const [backup] = db.versions(id).items
  assert.equal(backup.kind, 'restore')
  assert.deepEqual(db.version(id, backup.id), next)
  assert.equal(db.restoreVersion(id, 5, backup.id).doc.info.name, '修改后的姓名')
})

test('PDF resume text maps contacts, modules, dated items and unrecognized content', () => {
  const doc = checkResume(
    parseResumeText(
      '个人简历\n姓名：林晓  求职意向：前端开发\n13812345678 | xiao@example.com | 深圳\n教育背景\n南山大学\t软件工程 · 本科\t2019.09 – 2023.06\n实习经历\n2022.06 - 2022.08\t青山公司\t前端实习生\n负责测试。\n项目经历\n公交地图\t前端开发\t2023.07 - 至今\n• 完成地图。\n数据分析平台\t负责人\t2022.09 – 2023.05\n• 分析数据。\n专业技能\nTypeScript、SQL',
      'PDF简历',
    ),
  )
  assert.equal(doc.info.name, '林晓')
  assert.equal(doc.info.job, '前端开发')
  assert.equal(doc.info.city, '深圳')
  assert.equal(doc.info.phone, '13812345678')
  assert.equal(doc.info.email, 'xiao@example.com')
  assert.deepEqual(
    doc.sections.map((s) => s.kind),
    ['education', 'intern', 'project', 'skills'],
  )
  assert.equal(doc.sections[0].items[0].data.school, '南山大学')
  assert.equal(doc.sections[0].items[0].data.major, '软件工程')
  assert.equal(doc.sections[1].items[0].data.company, '青山公司')
  assert.equal(doc.sections[2].items.length, 2)
  assert.equal(doc.sections[2].items[0].data.end, '至今')
  assert.equal(doc.sections[2].items[0].data.detail, '完成地图。')
  assert.equal(doc.sections[2].items[1].data.start, '2022.09')
  assert.equal(doc.sections[3].items[0].data.detail, 'TypeScript、SQL')
  const unknown = '未能划入任何模块但仍然需要保留的资料。'.repeat(15)
  assert.equal(checkResume(parseResumeText(unknown, '原文')).sections[0].items[0].data.detail, unknown)
})

test('automatic retention does not trim manual versions', (t) => {
  const db = new ResumeStore(':memory:')
  t.after(() => db.close())
  const doc = blank('原稿', 'classic')
  db.save(doc, 0)
  const now = Date.now()
  const clock = t.mock.method(Date, 'now', () => now)
  db.createVersion(doc.id, 1, '保留这个版本')
  for (let i = 1; i <= 35; i++) {
    clock.mock.mockImplementation(() => now + 61000 * i)
    db.save({ ...doc, title: '简历' + i }, i)
  }
  const { items } = db.versions(doc.id)
  assert.equal(items.length, 31)
  assert.equal(items.at(-1).note, '保留这个版本')
  assert.equal(db.version(doc.id, items[0].id).title, '简历34')
})

test('PDF line layout handles a side column, dates beside roles and spaced titles', () => {
  const pieces = [
    ['陈 嘉 宁', '前端工程师', '教育背景', '测试大学'],
    ['工 作 经 历', '甲公司', '前端开发\t2024.08 – 至今', '• 测试应用。'],
  ]
  const text = pageText(
    pieces.flatMap((col, i) => col.map((text, j) => ({ text, x: i ? 240 : 30, y: 20 * j, w: 130, h: 12 }))),
    595,
  )
  const doc = checkResume(parseResumeText(text, '导入'))
  assert.equal(doc.info.name, '陈嘉宁')
  assert.equal(doc.sections[0].items[0].data.school, '测试大学')
  const work = doc.sections[1].items
  assert.equal(work.length, 1)
  assert.equal(work[0].data.company, '甲公司')
  assert.equal(work[0].data.role, '前端开发')
  assert.equal(work[0].data.start, '2024.08')
})

test('PDF columns are detected from fragmented Noto CJK headings before merging lines', () => {
  const left = [
    '陈嘉宁',
    '前端开发⼯程师',
    '教育背景',
    '浙江⼯业⼤学',
    '软件⼯程 · 本科',
    '2019.09 – 2023.06',
  ]
  const parts = [
    ...left.map((text, i) => ({ text, x: 39, y: 20 * i, w: 145, h: 12 })),
    { text: '⼯', x: 224, y: 0, w: 15, h: 15 },
    { text: '作经历', x: 241, y: 0, w: 49, h: 15 },
    { text: '宁波⽲川软件有限公司', x: 224, y: 20, w: 120, h: 12 },
    { text: '前端开发⼯程师', x: 224, y: 40, w: 84, h: 12 },
    { text: '2023.07 – ⾄今', x: 480, y: 40, w: 75, h: 12 },
    { text: '项', x: 224, y: 60, w: 15, h: 15 },
    { text: '⽬', x: 241, y: 60, w: 15, h: 15 },
    { text: '经历', x: 258, y: 60, w: 32, h: 15 },
    { text: '⻔店离线盘点⼯具', x: 224, y: 80, w: 100, h: 12 },
    { text: '▪ 优化⽤⼾的⻋辆管理⻚⾯。', x: 224, y: 100, w: 150, h: 12 },
  ]
  const text = pageText(parts, 595)
  assert.match(text, /2019\.09 – 2023\.06\n工作经历\n宁波禾川软件有限公司/)
  const doc = checkResume(parseResumeText(text, '双栏简历'))
  assert.equal(doc.info.job, '前端开发工程师')
  assert.deepEqual(
    doc.sections.map((s) => [s.kind, s.items.length]),
    [
      ['education', 1],
      ['work', 1],
      ['project', 1],
    ],
  )
  assert.equal(doc.sections[0].items[0].data.school, '浙江工业大学')
  assert.equal(doc.sections[1].items[0].data.company, '宁波禾川软件有限公司')
  assert.equal(doc.sections[1].items[0].data.end, '至今')
  assert.equal(doc.sections[2].items[0].data.project, '门店离线盘点工具')
  assert.equal(doc.sections[2].items[0].data.detail, '优化用户的车辆管理页面。')
})

test('reparsing PDF text normalizes CJK radicals without changing numbering or units', () => {
  const doc = parseResumeText('⽅宁\n⼯作经历\n⽲川公司\n① 优化⼯具的响应耗时⾄ 10 µs，覆盖 2 ㎞。', '原文')
  assert.equal(doc.info.name, '方宁')
  assert.equal(doc.sections[0].items[0].data.company, '禾川公司')
  assert.equal(doc.sections[0].items[0].data.detail, '① 优化工具的响应耗时至 10 µs，覆盖 2 ㎞。')
})

test('short PDF columns keep their reading order when adjacent fragments form a single line', () => {
  const parts = [
    ['林晓', 30, 0, 24],
    ['教育背景', 30, 20, 48],
    ['南山', 30, 40, 24],
    ['大学', 54, 40, 24],
    ['工作经历', 220, 0, 48],
    ['甲公司', 220, 20, 36],
    ['前端开发', 220, 40, 48],
    ['2024.07 – 至今', 380, 40, 80],
  ].map(([text, x, y, w]) => ({ text, x, y, w, h: 12 }))
  assert.equal(pageText(parts, 595), '林晓\n教育背景\n南山大学\n工作经历\n甲公司\n前端开发\t2024.07 – 至今')
})

test('PDF points retain wrapped lines without swallowing the next bullet or heading', () => {
  const parts = [
    ['项目经历', 0, 48],
    ['公交地图', 0, 48],
    ['• 实现多条件查询和筛选。', 0, 150],
    ['支持区域搜索。', 8, 90],
    ['• 增加导出功能', 0, 150],
    ['• 兼容移动端', 0, 150],
    ['专业技能', 0, 48],
    ['TypeScript', 0, 80],
  ].map(([text, x, w], i) => ({ text, x, y: i * 20, w, h: 12 }))
  const doc = parseResumeText(pageText(parts, 200), '导入')
  assert.equal(
    doc.sections[0].items[0].data.detail,
    '实现多条件查询和筛选。支持区域搜索。\n增加导出功能\n兼容移动端',
  )
  assert.equal(doc.sections[1].items[0].data.detail, 'TypeScript')
})

test('PDF line breaks before punctuation keep the final characters of a point together', () => {
  for (const marker of ['', '• ']) {
    const parts = [
      ['工作经历', 0, 48],
      ['甲公司', 0, 160],
      [marker + '切换门店时重复发起请', 0, 136],
      ['求。改为按需加载。', marker ? 10 : 0, 105],
      [marker + '还增加了缓存。', 0, 90],
    ].map(([text, x, w], i) => ({ text, x, y: i * 20, w, h: 12 }))
    const doc = parseResumeText(pageText(parts, 200), '导入')
    assert.equal(
      doc.sections[0].items[0].data.detail,
      '切换门店时重复发起请求。改为按需加载。\n还增加了缓存。',
    )
  }
})

test('single space field boundaries and dated headings in third-party resumes', () => {
  const doc = checkResume(
    parseResumeText(
      '张晓\n工作经验：3年\n教育经历\n2020.09-2024.06 江南大学 软件工程 本科\n工作经历\n远方软件公司 前端工程师 2024.07-至今\n负责性能优化。\n项目经验\n报表平台 核心开发 2025.03-2025.06',
      '简历',
    ),
  )
  assert.equal(doc.info.experience, '3年')
  assert.equal(doc.sections[0].items[0].data.school, '江南大学')
  assert.equal(doc.sections[0].items[0].data.major, '软件工程')
  assert.equal(doc.sections[1].items[0].data.company, '远方软件公司')
  assert.equal(doc.sections[1].items[0].data.role, '前端工程师')
  assert.equal(doc.sections[2].items[0].data.project, '报表平台')
})
