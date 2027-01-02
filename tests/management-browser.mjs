import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { startApi } from '../server/api.ts'
import { startWeb } from '../server/web.ts'
import { gallerySample } from '../src/examples.ts'

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const api = await startApi(':memory:', 0)
const web = await startWeb(api.port, 5198, process.argv.includes('--built'))
const url = web.resolvedUrls.local[0]
const dir = '.test-output/'
await mkdir(dir, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 850 } })
page.setDefaultTimeout(18000)
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('request', (req) => {
  if (/^https?:/.test(req.url()) && !req.url().startsWith(url)) errors.push(req.url())
})
page.on('requestfailed', (req) => console.log('request failed', req.url().slice(0, 120)))
page.on('console', (msg) => {
  if (msg.type() === 'error') console.log(msg.text().slice(0, 180))
})
const $ = (s) => page.locator(s)
const role = (name, type = 'button') => page.getByRole(type, { name, exact: true })
const click = (name) => role(name).click()
const link = (name) => role(name, 'link').click()
const field = (name) => page.getByLabel(name, { exact: true })
const values = (name) => field(name).evaluateAll((inputs) => inputs.map((input) => input.value))
const snap = (name) => page.screenshot({ path: dir + 'new-' + name + '.png' })
const saved = () => $('.save-state.saved').waitFor({ state: 'attached' })
const list = async () => (await (await page.request.get(url + 'api/resumes')).json()).entries
const mobile = async (small) =>
  page.setViewportSize(small ? { width: 375, height: 780 } : { width: 1366, height: 850 })
const fits = async () =>
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('dialog')].every((d) => d.scrollWidth <= d.clientWidth + 1),
    ),
  )
const pick = async (file) => {
  await field('选择 PDF 简历').setInputFiles(file)
  await $('.pdf-fields, .confirm-text[role=alert]').waitFor({ timeout: 90000 })
  assert.equal(await $('.confirm-text[role=alert]').count(), 0)
}
try {
  const doc = gallerySample()
  doc.title = '历史测试'
  doc.layout.template = 'banner'
  assert.ok((await page.request.post(url + 'api/resumes', { data: { doc } })).ok())
  await page.goto(url + '#/preview/' + doc.id, { waitUntil: 'networkidle' })
  await $('article.sheet .paper-name').waitFor()
  const pdf = await page.pdf({
    format: 'A4',
    preferCSSPageSize: true,
    printBackground: true,
    path: dir + 'import-test.pdf',
  })
  await link('返回编辑')
  await click('版本历史')
  await click('保存当前版本')
  await field('版本备注').fill('春招原版')
  await click('保存版本')
  await $('.version-list strong').getByText('春招原版').waitFor()
  await click('关闭')
  await field('姓名').fill('改名测试')
  await saved()
  await click('版本历史')
  await $('.version-scroll .paper-name').first().waitFor({ state: 'attached' })
  await page.waitForFunction(
    () => document.querySelector('dialog article .paper-name')?.textContent === '陈嘉宁',
  )
  await snap('history')
  await click('对比')
  assert.ok((await $('.version-diff').innerText()).includes('改名测试'))
  await mobile(true)
  await fits()
  await snap('history-mobile')
  await click('恢复此版本')
  await click('确认恢复')
  // 恢复请求完成前，版本历史和确认弹窗可能同时存在。
  await page.waitForFunction(() => !document.querySelector('dialog'))
  assert.equal(await field('姓名').inputValue(), '陈嘉宁')
  await field('所在城市').fill('深圳')
  await saved()
  await mobile(false)
  await $('.back-link').click()
  await click('历史测试 更多操作')
  await click('版本历史')
  await $('.version-list button').filter({ hasText: '恢复前备份' }).click()
  await page.waitForFunction(
    () => document.querySelector('dialog article .paper-name')?.textContent === '改名测试',
  )
  await click('另存为新简历')
  await page.waitForURL('**/#/edit/*')
  await saved()
  assert.equal(await field('姓名').inputValue(), '改名测试')
  await $('.back-link').click()
  await click('历史测试 更多操作')
  await click('删除简历')
  await click('确认删除')
  await role('编辑 历史测试', 'link').waitFor({ state: 'detached' })
  await link('回收站')
  await role('恢复简历').waitFor()
  await snap('trash')
  await click('恢复简历')
  await $('.empty').waitFor()
  await link('我的简历')
  await link('编辑 历史测试')
  await field('求职意向').fill('软件工程师')
  await saved()
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await field('求职意向').inputValue(), '软件工程师')
  await click('版本历史')
  await $('.version-list button').filter({ hasText: '春招原版' }).waitFor()
  await click('关闭')
  await $('.back-link').click()
  await click('历史测试 副本 更多操作')
  await click('删除简历')
  await click('确认删除')
  await role('编辑 历史测试 副本', 'link').waitFor({ state: 'detached' })
  await link('回收站')
  await click('永久删除')
  await click('确认删除')
  await $('.empty').waitFor()
  await link('我的简历')
  await $('.hero').waitFor()
  await mobile(true)
  await fits()
  await snap('home-mobile')
  await mobile(false)
  await snap('home')
  console.log('History and trash UI passed')
  const file = { name: '开发简历.pdf', mimeType: 'application/pdf', buffer: pdf }
  await pick(file)
  await snap('pdf')
  assert.equal(await field('姓名').inputValue(), '陈嘉宁')
  assert.equal(await field('求职意向').inputValue(), '前端开发工程师')
  assert.deepEqual(await values('学校名称'), ['浙江工业大学'])
  assert.deepEqual(await values('公司名称'), ['杭州三里街信息技术有限公司', '宁波禾川软件有限公司'])
  assert.deepEqual(await values('项目名称'), ['门店离线盘点工具', '周末公交地图'])
  await mobile(true)
  await fits()
  await snap('pdf-mobile')
  await role('结束时间').first().click()
  await role('6月').waitFor()
  assert.equal(await role('6月').getAttribute('aria-pressed'), 'true')
  await snap('pdf-month')
  await click('至今')
  assert.equal(await role('结束时间').first().innerText(), '至今')
  await click('查看原件')
  await click('取消')
  assert.equal((await list()).length, 1)
  await mobile(false)
  await pick(file)
  await click('识别原文')
  await field('识别原文').fill((await field('识别原文').inputValue()) + '\n自我评价\n• 注重质量')
  await click('重新解析原文')
  assert.equal(await field('个人概述').inputValue(), '注重质量')
  await click('添加一条个人概述')
  await field('个人概述 2').fill('注重用户体验')
  await field('姓名').fill('新姓名')
  await click('确认导入')
  await saved()
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await field('姓名').inputValue(), '新姓名')
  assert.equal((await list()).length, 2)
  await $('.summary .module-name').click()
  assert.equal(await field('个人概述 2').inputValue(), '注重用户体验')
  await click('添加获奖情况模块')
  await click('时间')
  await field('选择年份').selectOption('2023')
  await click('下一年')
  assert.equal(await field('选择年份').inputValue(), '2024')
  assert.equal(await role('至今').count(), 0)
  await role('3月').press('ArrowRight')
  await page.keyboard.press('Enter')
  assert.equal(await role('时间').innerText(), '2024.04')
  await click('时间')
  await click('清空')
  assert.equal(await role('时间').innerText(), '选择年月')
  await click('时间')
  await click('本月')
  assert.match(await role('时间').innerText(), /^\d{4}\.\d{2}$/)
  await saved()
  await page.reload({ waitUntil: 'networkidle' })
  await $('.award .module-name').click()
  assert.match(await role('时间').innerText(), /^\d{4}\.\d{2}$/)
  await $('.back-link').click()
  await field('选择 PDF 简历').setInputFiles({ ...file, buffer: Buffer.from('not a pdf') })
  await $('dialog [role=alert]').waitFor()
  await click('返回')
  assert.equal((await list()).length, 2)
  console.log('PDF review and import passed')
  const scan = await browser.newPage({ viewport: { width: 900, height: 1150 }, deviceScaleFactor: 2 })
  await scan.setContent(
    '<body style="padding:50px;font:32px Arial;background:white"><h1>陈嘉宁</h1><p>13812345678</p><p>test@example.com</p><h2>教育背景</h2><p>浙江工业大学</p><p>2019.09 - 2023.06</p></body>',
  )
  const image = await scan.screenshot()
  await scan.setContent(
    '<img style="width:100%" src="data:image/png;base64,' +
      image.toString('base64') +
      '"/><div style="break-before:page"><h2>专业技能</h2><p>TypeScript</p></div>',
  )
  const scanned = await scan.pdf({ format: 'A4', printBackground: true, path: dir + 'scan-test.pdf' })
  await scan.close()
  await pick({ ...file, buffer: scanned })
  await snap('ocr')
  assert.ok((await $('.pdf-summary').innerText()).includes('OCR'))
  assert.equal(await field('姓名').inputValue(), '陈嘉宁')
  assert.equal(await field('学校名称').inputValue(), '浙江工业大学')
  assert.equal(await field('技能描述').inputValue(), 'TypeScript')
  await click('下一页')
  await $('.pdf-image img[alt="原件第 2 页"]').waitFor({ state: 'visible' })
  await click('上一页')
  await $('.pdf-image img[alt="原件第 1 页"]').waitFor({ state: 'visible' })
  await click('识别原文')
  assert.match(await field('识别原文').inputValue(), /138\s*1234\s*5678|test@example.com/)
  await click('取消')
  assert.deepEqual(errors, [])
  console.log('Local OCR and offline checks passed')
} catch (err) {
  console.log('UI errors', errors)
  await snap('failure')
  throw err
} finally {
  await browser.close()
  await web.close()
  await api.close()
}
