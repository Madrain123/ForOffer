import { chromium } from 'playwright-core'
import { checkMaterials } from './materials-browser.mjs'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { startWeb } from '../server/web.ts'
import { startApi } from '../server/api.ts'
import { blank, entry, section, templates, templateKeys } from '../src/model.ts'
import { gallerySample } from '../src/examples.ts'
import { prefix, restore } from '../src/storage.ts'
const output = '.test-output/'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const api = await startApi(':memory:', 0)
const web = await startWeb(api.port, 5197)
const url = web.resolvedUrls.local[0]
assert.notEqual(new URL(url).port, '5173')
const page = await browser.newPage({ viewport: { width: 1366, height: 840 } })
page.setDefaultTimeout(12000)
page.setDefaultNavigationTimeout(45000)
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
const role = (name, type = 'button') => page.getByRole(type, { name, exact: true })
const click = (name) => role(name).click()
const $ = (selector) => page.locator(selector)
const fill = (label, v) => page.getByLabel(label, { exact: true }).fill(v)
const snap = (name) => page.screenshot({ path: output + name + '.png' })
const home = () => $('.back-link').click()
const autoFit = () => role('自动排成一页', 'switch').click()
const pageCount = () => $('article.sheet').count()
const newTemplates = ['register', 'banner', 'letterpress', 'chronicle']
async function checkMarkers(sheet, key) {
  const points = await sheet.locator('.detail').evaluateAll((rows) =>
    rows.map((row) => {
      const marker = getComputedStyle(row, '::before')
      const block = row.parentElement
      const consecutive = block.previousElementSibling?.querySelector('.detail')
      return {
        marker: marker.content,
        indent: parseFloat(getComputedStyle(row).paddingLeft),
        width: parseFloat(marker.width),
        gap: consecutive ? parseFloat(getComputedStyle(block).paddingTop) : null,
      }
    }),
  )
  assert.ok(points.length > 0)
  for (const point of points) {
    assert.match(point.marker, /^"[•▪–]"$/, key)
    assert.equal(point.marker, JSON.stringify(templates[key].marker), key)
    assert.ok(point.indent > point.width, key + ' needs room between the marker and the body')
    if (point.gap !== null) assert.ok(point.gap > 0, key + ' needs space between points')
  }
}
const checkPageBounds = async (message) => {
  const overflow = await $('article.sheet').evaluateAll((sheets) =>
    sheets.some((s) => s.scrollHeight > s.clientHeight || s.scrollWidth > s.clientWidth),
  )
  assert.equal(overflow, false, message)
}
const manualValues = () => $('.slider input').evaluateAll((inputs) => inputs.map((el) => el.value))
try {
  await page.goto(url, { waitUntil: 'networkidle' })
  assert.equal(await $('.cards article').count(), 3)
  await click('星标简历')
  assert.equal(await $('.cards article').count(), 1)
  await $('.filters button').first().click()
  await fill('搜索简历', '陈宇航')
  assert.equal(await $('.cards article').count(), 1)
  await click('清除搜索')
  await click('列表视图')
  await $('.sort').click()
  await click('最早编辑')
  assert.equal(await $('.card-info a').first().innerText(), 'UI 设计师 · 校招版')
  await click('网格视图')
  await click('新建简历')
  assert.equal(await $('.choose-template button').first().getAttribute('aria-pressed'), 'true')
  assert.equal(await $('.choose-template button').first().locator('.thumbnail > .classic').count(), 1)
  await fill('简历名称', '校招测试')
  await click('清新简约')
  await snap('dialog')
  await click('创建简历')
  await $('.empty-paper').first().waitFor({ state: 'visible' })
  await fill('姓名', '周可心')
  await fill('求职意向', '前端开发')
  await fill('电子邮箱', 'demo@example.com')
  await $('.photo-control input').setInputFiles(output + 'dialog.png')
  await $('.photo-target img').waitFor()
  await click('移除')
  await click('添加教育背景模块')
  await fill('学校名称', '南山大学')
  await click('添加教育背景')
  await page.getByLabel('学校名称').last().fill('北山学院')
  await click('上移条目 2')
  assert.equal(await page.getByLabel('学校名称').first().inputValue(), '北山学院')
  await click('隐藏教育背景模块')
  assert.equal(await $('article.sheet').getByText('北山学院').count(), 0)
  await click('添加教育背景模块')
  assert.equal(await page.getByLabel('学校名称').first().inputValue(), '北山学院')
  await click('删除条目 2')
  await click('确认删除')
  assert.equal(await page.getByLabel('学校名称').count(), 1)
  await fill('在校经历', '担任学院志愿者')
  await click('添加一条在校经历')
  assert.equal(await $('.point-row textarea').count(), 2)
  assert.equal(await $('.point-row textarea:focus').getAttribute('aria-label'), '在校经历 2')
  assert.equal(await $('article.sheet .detail').count(), 1)
  await fill('在校经历 2', '组织读书会')
  await click('上移在校经历 2')
  assert.deepEqual(await $('article.sheet .detail').allTextContents(), ['组织读书会', '担任学院志愿者'])
  await click('删除在校经历 2')
  await click('确认删除')
  await fill('在校经历', '')
  await click('添加项目经历模块')
  await fill('项目名称', '浏览器编辑器')
  await fill('担任角色', '核心开发者')
  await click('开始时间')
  await page.getByLabel('选择年份').selectOption('2024')
  await click('4月')
  assert.equal(await role('开始时间').innerText(), '2024.04')
  await click('结束时间')
  await page.getByLabel('选择年份').selectOption('2024')
  await click('8月')
  assert.equal(await role('结束时间').innerText(), '2024.08')
  await click('结束时间')
  await role('8月').waitFor()
  assert.equal(await role('8月').getAttribute('aria-pressed'), 'true')
  await snap('date-picker')
  await click('至今')
  assert.equal(await role('结束时间').innerText(), '至今')
  assert.equal(await $('article.sheet time').innerText(), '2024.04 – 至今')
  await fill('项目描述', '开发简历编辑并支持导出')
  await click('添加一条项目描述')
  await fill('项目描述 2', '• 实现九种模板的实时预览')
  assert.equal(await page.getByLabel('项目描述 2', { exact: true }).inputValue(), '实现九种模板的实时预览')
  await checkMarkers($('article.sheet'), 'modern')
  await snap('point-editor')
  await $('.editor-actions a').click()
  await click('经典专业')
  await checkMarkers($('article.sheet'), 'classic')
  await click('清新简约')
  await checkMarkers($('article.sheet'), 'modern')
  await home()
  await $('.project .module-name').click()
  assert.equal(await page.getByLabel('项目描述 2', { exact: true }).inputValue(), '实现九种模板的实时预览')
  await click('删除项目描述 2')
  await click('确认删除')
  assert.equal(await $('article.sheet .detail.automatic').count(), 1)
  await click('上移模块')
  assert.deepEqual(await $('article.sheet .section-title').allTextContents(), ['项目经历', '教育背景'])
  await snap('entry')
  await $('.save-state.saved').waitFor()
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await page.getByLabel('姓名', { exact: true }).inputValue(), '周可心')
  await $('.editor-actions a').click()
  await click('雅致商务')
  await click('紫色')
  await page.getByLabel('正文字号', { exact: true }).press('ArrowRight')
  await page.getByLabel('正文字体').selectOption('serif')
  await click('放大')
  await click('适应页面宽度')
  await page.evaluate(() => {
    window.print = () => {
      window.didPrint = true
    }
  })
  await click('打印 / 保存 PDF')
  assert.ok(await page.evaluate(() => window.didPrint))
  await home()
  await click('添加专业技能模块')
  const para = '经历开始' + '简历编辑和模块管理功能'.repeat(450) + '经历结束'
  await fill('技能描述', para)
  await $('.editor-actions a').click()
  await $('article.sheet').nth(2).waitFor()
  assert.equal(
    (await $('article.sheet .detail').allTextContents()).join(''),
    '开发简历编辑并支持导出' + para,
  )
  const pages = await $('article.sheet').count()
  await autoFit()
  assert.equal(await pageCount(), pages)
  assert.match(await $('#layout-hint').textContent(), /内容过长/)
  assert.equal(
    (await $('article.sheet .detail').allTextContents()).join(''),
    '开发简历编辑并支持导出' + para,
  )
  await autoFit()
  console.log('Preview pages:', pages)
  await page.pdf({
    path: output + 'long.pdf',
    format: 'A4',
    preferCSSPageSize: true,
    printBackground: true,
  })
  const saving = page.waitForEvent('download')
  await click('导出json')
  const file = await saving
  await file.saveAs(output + 'restore.json')
  await home()
  await home()
  await click('校招测试 更多操作')
  await click('复制简历')
  await click('校招测试 副本 更多操作')
  await click('重命名')
  await fill('简历名称', '第二份')
  await click('保存')
  await role('编辑 第二份', 'link').click()
  await fill('姓名', '新名字')
  await home()
  await role('编辑 校招测试', 'link').click()
  assert.equal(await page.getByLabel('姓名', { exact: true }).inputValue(), '周可心')
  await home()
  await click('第二份 更多操作')
  await click('删除简历')
  await click('确认删除')
  await $('.hero input').setInputFiles(output + 'restore.json')
  await $('article.sheet').nth(2).waitFor()
  assert.equal(await $('.doc-title').textContent(), '校招测试 (2)')
  assert.equal(await $('article.sheet.elegant').count(), pages)
  await page.setViewportSize({ width: 375, height: 780 })
  await click('选择 / 添加模块')
  await click('添加实习经历模块')
  await fill('公司名称', '测试团队')
  await $('.editor-actions a').click()
  await click('排版设置')
  await autoFit()
  await snap('mobile-layout')
  await autoFit()
  await click('经典专业')
  await page.keyboard.press('Escape')
  await home()
  await home()
  await role('简历模板', 'link').click()
  // The hash change can finish before React renders the gallery. count() reads immediately.
  const galleryCards = $('.gallery .resume-card')
  await galleryCards.nth(templateKeys.length - 1).waitFor({ state: 'visible' })
  assert.equal(await galleryCards.count(), templateKeys.length)
  assert.deepEqual((await $('.gallery h3').allTextContents()).slice(0, 3), [
    '经典专业',
    '侧栏索引',
    '双栏履历',
  ])
  await $('.toast').waitFor({ state: 'hidden' })
  await snap('gallery-mobile')
  await click('放大预览侧栏索引')
  await click('下一款')
  await $('dialog .thumbnail > .banner').waitFor()
  await snap('sample-mobile')
  await page.keyboard.press('ArrowRight')
  await $('dialog .thumbnail > .letterpress').waitFor()
  await page.keyboard.press('ArrowLeft')
  await $('dialog .thumbnail > .banner').waitFor()
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1366, height: 840 })
  await snap('gallery')
  const firstCard = await $('.gallery .resume-card:has(.cover.register)').boundingBox()
  const secondCard = await $('.gallery .resume-card:has(.cover.banner)').boundingBox()
  await page.screenshot({
    path: output + 'replacement-templates.png',
    clip: {
      x: firstCard.x - 12,
      y: firstCard.y - 12,
      width: secondCard.x + secondCard.width - firstCard.x + 24,
      height: firstCard.height + 24,
    },
  })
  await click('放大预览经典专业')
  for (const key of templateKeys) {
    const preview = $('dialog .thumbnail > .sheet.' + key)
    await preview.waitFor()
    await checkMarkers(preview, key)
    assert.ok((await preview.textContent()).includes('阅读英文技术文档。'))
    assert.ok(
      await preview.evaluate(
        (el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth,
      ),
      key,
    )
    if (newTemplates.includes(key)) {
      await snap('sample-' + key)
    }
    await click('下一款')
  }
  await $('dialog .thumbnail > .classic').waitFor()
  await click('下一款')
  await $('dialog .thumbnail > .register').waitFor()
  await $('dialog .btn.primary').click()
  assert.equal(await role('侧栏索引').getAttribute('aria-pressed'), 'true')
  await page.setViewportSize({ width: 375, height: 780 })
  await click('创建简历')
  await $('article.sheet.register .empty-paper').waitFor({ state: 'attached' })
  assert.equal(await page.getByLabel('姓名', { exact: true }).inputValue(), '')
  await $('.save-state.saved').waitFor({ state: 'attached' })
  await page.reload({ waitUntil: 'networkidle' })
  await $('article.sheet.register .empty-paper').waitFor({ state: 'attached' })
  await page.setViewportSize({ width: 1280, height: 720 })
  for (const input of await $('.field input').all()) await input.fill('简历'.repeat(80))
  await $('.editor-header .primary').click()
  await $('.slider input').first().waitFor({ state: 'attached' })
  for (const slider of await $('.slider input').all()) await slider.press('End')
  for (const key of [...newTemplates, 'classic']) {
    await click(templates[key].name)
    await $('article.sheet.' + key)
      .nth(1)
      .waitFor()
    await checkPageBounds(key + ' profile exceeds A4 page')
    assert.equal(await $('article.sheet .paper-columns').count(), 0)
  }
  await page.pdf({
    path: output + 'profile.pdf',
    format: 'A4',
    preferCSSPageSize: true,
    printBackground: true,
  })
  await $('.save-state.saved').waitFor()
  assert.equal(await page.evaluate(() => localStorage.length), 0)
  const old = blank('迁移校验', 'classic')
  old.sections = [
    { ...section('work', entry({ company: '测试单位', detail: '一行\n二行' })), visible: false },
  ]
  old.starred = true
  old.sections[0].items[0].data.detail = '• 一行\n• 二行'
  const oldKey = prefix + old.id
  const raw = JSON.stringify(old)
  await page.evaluate(
    ([key, value]) => {
      localStorage.setItem('foroffer:v1:initialized', 'yes')
      localStorage.setItem(key, value)
    },
    [oldKey, raw],
  )
  const openOld = () => page.goto(url + '?migrate=1#/edit/' + old.id, { waitUntil: 'networkidle' })
  let migrations = 0
  page.on('request', (req) => {
    if (req.url().endsWith('/api/migrate')) migrations++
  })
  await openOld()
  const endpoint = url + 'api/resumes/' + old.id
  const stored = async () => (await page.request.get(endpoint)).json()
  assert.deepEqual((await stored()).doc, old)
  await click('添加工作经历模块')
  assert.deepEqual(await $('.point-row textarea').evaluateAll((rows) => rows.map((r) => r.value)), [
    '一行',
    '二行',
  ])
  await checkMarkers($('article.sheet'), 'classic')
  await fill('工作内容与成果', '1. 有编号')
  assert.equal(await $('article.sheet .detail.manual').count(), 1)
  assert.equal(await $('article.sheet .detail.automatic').count(), 1)
  await $('.save-state.saved').waitFor()
  assert.equal((await stored()).doc.sections[0].items[0].data.detail, '1. 有编号\n二行')
  await $('.module.basic').click()
  await page.route(endpoint, (route) => route.abort())
  await fill('姓名', '断网版本')
  await $('.save-state.failed').waitFor()
  assert.equal((await stored()).doc.info.name, '')
  await page.unroute(endpoint)
  await click('重试')
  await $('.save-state.saved').waitFor()
  assert.equal((await stored()).doc.info.name, '断网版本')
  await page.getByLabel('姓名', { exact: true }).press('End')
  await page.getByLabel('姓名', { exact: true }).pressSequentially('abcdefghijk')
  await $('.save-state.saved').waitFor()
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await page.getByLabel('姓名', { exact: true }).inputValue(), '断网版本abcdefghijk')
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), oldKey), raw)
  const another = await browser.newPage()
  await another.goto(url + '#/edit/' + old.id, { waitUntil: 'networkidle' })
  assert.equal(await another.getByLabel('姓名', { exact: true }).inputValue(), '断网版本abcdefghijk')
  await fill('姓名', '主页面修改')
  await $('.save-state.saved').waitFor()
  await another.getByLabel('姓名', { exact: true }).fill('过时的页面修改')
  await another.locator('.save-state.failed').waitFor()
  assert.equal((await stored()).doc.info.name, '主页面修改')
  await another.close()
  await home()
  await click('迁移校验 更多操作')
  await click('删除简历')
  await click('确认删除')
  await role('编辑 迁移校验', 'link').waitFor({ state: 'detached' })
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal((await page.request.get(endpoint)).status(), 404)
  assert.equal(migrations, 1, 'do not upload the legacy library again on reload')
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), oldKey), raw)
  assert.equal((await page.request.get(url + 'api/health')).status(), 200)
  const foreign = await page.request.post(url + 'api/migrate', {
    headers: { Origin: 'https://example.org' },
    data: { records: [], initialized: true },
  })
  assert.equal(foreign.status(), 403)

  // Realistic A4 fixture: a resume which spills onto a second page.
  await role('预览 产品经理 · 社招版', 'link').click()
  await click('紧凑')
  assert.equal(await page.getByLabel('正文字号', { exact: true }).inputValue(), '14')
  await click('舒展')
  for (const slider of await $('.slider input').all()) await slider.press('End')
  const original = await manualValues()
  const originalPages = await pageCount()
  assert.ok(originalPages > 1)
  const content = await $('article.sheet').allTextContents()
  await autoFit()
  assert.equal(await pageCount(), 1)
  assert.equal(await $('article.sheet').textContent(), content.join(''))
  await autoFit()
  assert.equal(await pageCount(), originalPages)
  assert.deepEqual(await manualValues(), original)
  await click('重置')
  await click('舒展')
  await page.getByLabel('正文字号', { exact: true }).press('End')
  await autoFit()
  assert.equal(await $('.tpl-options button').first().textContent(), '经典专业')
  for (const [key, { name }] of Object.entries(templates)) {
    await click(name)
    assert.equal(await pageCount(), 1)
    const paper = $('article.sheet.' + key)
    await paper.waitFor()
    await checkMarkers(paper, key)
    if (key === 'banner') {
      const text = content.join('')
      const work = text.indexOf('工作经历')
      const skills = text.indexOf('专业技能')
      assert.equal(
        await paper.locator('.side-column').textContent(),
        text.slice(0, work) + text.slice(skills),
      )
      assert.equal(await paper.locator('.main-column').textContent(), text.slice(work, skills))
    } else {
      assert.equal(await paper.textContent(), content.join(''))
    }
    assert.ok(
      await paper.evaluate((el) => {
        const last = el.lastElementChild.getBoundingClientRect()
        const scale = el.getBoundingClientRect().width / el.offsetWidth
        return (
          last.bottom <=
            el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el).paddingBottom) * scale &&
          el.scrollWidth <= el.clientWidth
        )
      }),
      name,
    )
    await snap('preview-' + key)
    await page.pdf({
      path: output + key + '.pdf',
      format: 'A4',
      preferCSSPageSize: true,
      printBackground: true,
    })
  }
  await page.getByLabel('正文字体', { exact: true }).selectOption('kai')
  await page.getByLabel('模块标题大小', { exact: true }).press('ArrowRight')
  await $('.save-state.saved').waitFor()
  const exported = page.waitForEvent('download')
  await click('导出json')
  const json = await exported
  assert.match(json.suggestedFilename(), /\.json$/)
  const copy = restore(await readFile(await json.path(), 'utf8'))
  assert.equal(copy.layout.autoFit, true)
  assert.equal(copy.layout.template, 'academic')
  assert.equal(copy.layout.font, 'kai')
  assert.equal(copy.layout.headingScale, 1.29)
  assert.ok(copy.sections.every((s) => s.items.every((i) => !/^\s*•/m.test(i.data.detail ?? ''))))
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await role('自动排成一页', 'switch').getAttribute('aria-checked'), 'true')
  assert.equal(await pageCount(), 1)
  await autoFit()
  assert.equal(await page.getByLabel('正文字号', { exact: true }).inputValue(), '19')
  // Default-size body copy spanning two pages must shrink without any omissions.
  const dense = blank('单页排版验证', 'classic')
  dense.info.name = '张文清'
  const lines = Array.from(
    { length: 45 },
    (_, i) => '经历 ' + (i + 1) + ' · 设计并实现本地简历数据的保存、校验和版本管理。',
  )
  dense.sections = [
    section('work', entry({ company: '研发团队', role: '工程师', detail: lines.join('\n') })),
  ]
  const imported = await page.request.post(url + 'api/resumes', { data: { doc: dense } })
  assert.ok(imported.ok())
  await page.goto(url + '?dense=1#/preview/' + dense.id, { waitUntil: 'networkidle' })
  assert.equal(await pageCount(), 2)
  await autoFit()
  assert.equal(await pageCount(), 1)
  assert.deepEqual(await $('article.sheet .detail').allTextContents(), lines)
  assert.ok(await $('article.sheet').evaluate((el) => parseFloat(getComputedStyle(el).fontSize) >= 12))
  await page.pdf({
    path: output + 'fitted.pdf',
    format: 'A4',
    preferCSSPageSize: true,
    printBackground: true,
  })
  await $('.save-state.saved').waitFor()
  await home()
  await $('.work .module-name').click()
  assert.equal(await $('.point-row textarea').count(), 45)
  await fill('工作内容与成果', lines.join('').repeat(4))
  assert.ok((await pageCount()) > 1)
  assert.equal(await $('article.sheet .detail.automatic').count(), lines.length)
  assert.ok((await $('article.sheet .detail.continued').count()) > 0)
  await fill('工作内容与成果', lines[0])
  assert.equal(await pageCount(), 1)
  await $('.save-state.saved').waitFor()
  // A gallery example, saved as a real document, should print just like the preview.
  for (const key of templateKeys) {
    const sample = gallerySample()
    sample.layout.template = key
    sample.layout.color = templates[key].color
    const saved = await page.request.post(url + 'api/resumes', { data: { doc: sample } })
    assert.ok(saved.ok())
    await page.goto(url + '?sample=' + key + '#/preview/' + sample.id, { waitUntil: 'networkidle' })
    const paper = $('article.sheet.' + key)
    assert.equal(await pageCount(), 1)
    await checkMarkers(paper, key)
    assert.equal(await paper.locator('.profile-photo').count(), 0)
    assert.ok((await paper.textContent()).includes('阅读英文技术文档。'))
    await page.pdf({
      path: output + 'sample-' + key + '.pdf',
      format: 'A4',
      preferCSSPageSize: true,
      printBackground: true,
    })
  }
  const longDoc = blank('跨页测试', 'letterpress')
  longDoc.info.name = '谢嘉'
  longDoc.info.email = 'resume@example.com'
  longDoc.info.website = 'example.com'
  const paragraph = '检查中文和 English 混排、换行、跨页之后的完整性。'.repeat(220)
  longDoc.sections = [
    section('project', entry({ project: '数据报表', link: 'example.com/report', detail: paragraph })),
    section('skills', entry({ detail: '末行标记' })),
  ]
  assert.ok((await page.request.post(url + 'api/resumes', { data: { doc: longDoc } })).ok())
  await page.goto(url + '?long=1#/preview/' + longDoc.id, { waitUntil: 'networkidle' })
  for (const key of newTemplates) {
    await click(templates[key].name)
    await $('article.sheet.' + key)
      .nth(1)
      .waitFor()
    await checkPageBounds(key + ' long paragraph exceeds A4 page')
    const details = (await $('article.sheet .detail').allTextContents()).join('')
    assert.equal(details, key === 'banner' ? '末行标记' + paragraph : paragraph + '末行标记')
    if (key === 'register' || key === 'banner') {
      assert.equal(await $('article.sheet .contacts span').count(), 2)
      assert.equal(await $('article.sheet .section-title').count(), 2)
      if (key === 'banner') {
        assert.equal(await $('article.sheet .paper-columns').count(), 1)
        assert.equal(await $('article.sheet').nth(1).locator('.paper-columns').count(), 0)
      }
      await page.pdf({
        path: output + key + '-long.pdf',
        format: 'A4',
        preferCSSPageSize: true,
        printBackground: true,
      })
    }
  }
  await $('.save-state.saved').waitFor()
  // Large skills and short jobs exercise reflow in the opposite direction.
  const sideDoc = blank('侧栏跨页', 'banner')
  sideDoc.sections = [
    section('skills', entry({ detail: paragraph })),
    section('education', entry({ school: '测试大学' })),
    section('work', entry({ company: '测试单位' })),
    { ...section('award', entry({ name: '隐藏奖项' })), visible: false },
  ]
  assert.ok((await page.request.post(url + 'api/resumes', { data: { doc: sideDoc } })).ok())
  await page.goto(url + '?side=1#/preview/' + sideDoc.id, { waitUntil: 'networkidle' })
  assert.ok((await pageCount()) > 1)
  assert.equal(await $('article.sheet .paper-columns').count(), 1)
  assert.equal((await $('article.sheet .detail').allTextContents()).join(''), paragraph)
  assert.deepEqual(await $('article.sheet .section-title').allTextContents(), [
    '专业技能',
    '工作经历',
    '教育背景',
  ])
  await checkPageBounds('left column continuation exceeds A4 page')
  await click('侧栏索引')
  assert.deepEqual(await $('article.sheet .section-title').allTextContents(), [
    '专业技能',
    '教育背景',
    '工作经历',
  ])
  assert.equal((await $('article.sheet .detail').allTextContents()).join(''), paragraph)
  await checkPageBounds('multiline margin heading exceeds A4 page')
  await $('.save-state.saved').waitFor()
  await checkMaterials(page, url, output)
  assert.deepEqual(errors, [])
  console.log('All browser checks passed.')
} catch (e) {
  await snap('failure')
  console.error(errors)
  throw e
} finally {
  await browser.close()
  await web.close()
  await api.close()
}
