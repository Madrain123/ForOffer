import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { startApi } from '../server/api.ts'
import { startWeb } from '../server/web.ts'
import { gallerySample } from '../src/examples.ts'
import { resumeMaterials } from '../src/material.ts'

// A fresh browser context and a throwaway database keep local resumes out of the README.
const output = 'docs/images'
await mkdir(output, { recursive: true })
const api = await startApi(':memory:', 0)
let web, browser
try {
  web = await startWeb(api.port, 5199, true)
  const url = web.resolvedUrls.local[0]
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN' })
  page.setDefaultTimeout(15000)
  const go = (route) => page.goto(url + '#/' + route, { waitUntil: 'networkidle' })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const save = async (name, fullPage = false) => {
    await page.mouse.move(0, 0)
    await page.locator('.toast').waitFor({ state: 'hidden' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled', fullPage })
  }
  const post = async (path, data) => {
    const response = await page.request.post(url + 'api/' + path, { data })
    if (!response.ok()) throw Error(await response.text())
  }

  await go('')
  await page.locator('.resume-card').first().waitFor()
  await save('home')
  const { entries } = await (await page.request.get(url + 'api/resumes')).json()
  const { doc, revision } = entries.find(({ doc }) => doc.info.name === '林知夏')
  await go('edit/' + doc.id)
  await page.locator('.work .module-name').click()
  await page.locator('.point-row').first().waitFor()
  await save('editor')
  await go('templates')
  await page.locator('.gallery .resume-card').last().waitFor()
  await save('templates', true)

  await post('materials/import', {
    resumeId: doc.id,
    revision,
    keys: resumeMaterials(doc).map((row) => row.id),
  })
  await go('materials')
  await page.locator('.material-list li').first().waitFor()
  await save('materials')

  await post('resumes/' + doc.id + '/versions', { revision, note: '产品经理 · 通用版' })
  await go('edit/' + doc.id)
  await page.getByLabel('求职意向', { exact: true }).fill('企业服务产品经理')
  await page.locator('.save-state.saved').waitFor()
  await page.locator('.work .module-name').click()
  await page
    .getByLabel('工作内容与成果', { exact: true })
    .first()
    .fill('负责企业协作平台的版本规划，协调设计、研发与运营团队，交付 12 个版本。')
  await page.locator('.save-state.saved').waitFor()
  await click('版本历史')
  await page.locator('.version-list strong').getByText('产品经理 · 通用版').click()
  await click('对比')
  await page.locator('.version-diff').getByText('企业服务产品经理', { exact: true }).waitFor()
  await save('history')

  const sample = gallerySample()
  await post('resumes', { doc: sample })
  await page.reload({ waitUntil: 'networkidle' })
  await go('preview/' + sample.id)
  await page.locator('article.sheet .paper-name').waitFor()
  const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true })
  await go('')
  await page.getByLabel('选择 PDF 简历').setInputFiles({
    name: '陈嘉宁 · 前端开发工程师.pdf',
    mimeType: 'application/pdf',
    buffer: pdf,
  })
  await page.locator('.pdf-fields').waitFor()
  await page.locator('.pdf-image img').first().waitFor()
  await save('pdf-import')
} finally {
  await browser?.close()
  await web?.close()
  await api.close()
}
