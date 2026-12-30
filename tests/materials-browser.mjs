import assert from 'node:assert/strict'
import { blank, entry, section } from '../src/model.ts'
import { newMaterial } from '../src/material.ts'

export async function checkMaterials(page, url, output) {
  const $ = (s) => page.locator(s)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const link = (name) => page.getByRole('link', { name, exact: true }).click()
  const fill = (name, value) => page.getByLabel(name, { exact: true }).fill(value)
  const snap = (name) => page.screenshot({ path: output + 'materials-' + name + '.png' })
  async function add(kind, fields) {
    await click('添加资料')
    await $('dialog').getByRole('button', { name: kind, exact: true }).click()
    for (const [name, value] of Object.entries(fields)) {
      if (name === '开始时间' || name === '结束时间') {
        const [year, month] = value.split('.')
        await click(name)
        await page.getByLabel('选择年份').selectOption(year)
        await click(Number(month) + '月')
      } else await fill(name, value)
    }
    await click('保存资料')
    await $('dialog').waitFor({ state: 'detached' })
  }
  await page.setViewportSize({ width: 1366, height: 840 })
  await page.goto(url + '#/materials', { waitUntil: 'networkidle' })
  await $('.material-empty').waitFor()
  await snap('empty')
  await click('上传照片')
  await $('dialog .photo-control input').setInputFiles(output + 'dialog.png')
  await $('dialog .photo-target img').waitFor()
  await fill('资料名称（选填）', '一寸照')
  await click('保存资料')
  await $('.material-photo').waitFor()
  await add('基本信息', { 姓名: '林知夏', 所在城市: '南京', 电子邮箱: 'hello@example.com' })
  await add('实习经历', {
    公司名称: '北岸出版社',
    实习岗位: '编辑助理',
    实习内容: '参与文稿校对，整理读者来信。',
  })
  await add('项目经历', {
    项目名称: '门店盘点工具',
    担任角色: '前端开发',
    开始时间: '2025.09',
    结束时间: '2026.03',
    项目描述: '支持离线扫码，网络恢复后同步库存。',
  })
  await add('项目经历', {
    项目名称: '周末公交地图',
    项目链接: 'example.com/map',
    项目描述: '• 根据发车间隔筛选线路。\n● 支持键盘切换站点。',
  })
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await $('.material-list li').count(), 5)
  await snap('list')
  await fill('搜索资料', '扫码')
  assert.equal(await $('.material-list li').count(), 1)
  await click('清空搜索')
  await link('我的简历')
  await click('新建简历')
  await fill('简历名称', '资料复用测试')
  await click('创建简历')
  await fill('姓名', '沿用姓名')
  await click('从资料库导入')
  await $('.material-option').click()
  await $('.material-replace').waitFor()
  await click('确认导入')
  assert.equal(await page.getByLabel('姓名', { exact: true }).inputValue(), '沿用姓名')
  assert.equal(await page.getByLabel('电子邮箱', { exact: true }).inputValue(), 'hello@example.com')
  await click('从资料库选照片')
  await $('.material-option').click()
  await click('确认导入')
  const photo = await $('.photo-target img').getAttribute('src')
  assert.ok(photo.startsWith('data:image/jpeg;base64,'))
  await snap('basic')
  await click('添加项目经历模块')
  await click('从资料库导入')
  await $('.material-option').first().waitFor()
  assert.equal(await $('.material-option').count(), 2)
  await $('.material-option').nth(1).click()
  await $('.material-option').nth(0).click()
  await snap('picker')
  await click('确认导入（2）')
  const projects = page.getByLabel('项目名称', { exact: true })
  assert.equal(await projects.count(), 2)
  assert.equal(await projects.first().inputValue(), '门店盘点工具')
  assert.equal(await projects.last().inputValue(), '周末公交地图')
  assert.equal(await page.getByLabel('项目描述 2', { exact: true }).inputValue(), '支持键盘切换站点。')
  assert.equal(await page.getByLabel('项目链接', { exact: true }).last().inputValue(), 'example.com/map')
  await click('从资料库导入')
  await $('.material-option:disabled').first().waitFor()
  assert.equal(await $('.material-option:disabled').count(), 2)
  await click('取消')
  await projects.first().fill('门店盘点工具 · 定制版')
  await $('.entry-tools .store-button').first().click()
  await click('保存资料')
  await $('dialog').waitFor({ state: 'detached' })
  await $('.save-state.saved').waitFor()
  await page.setViewportSize({ width: 375, height: 780 })
  await click('选择 / 添加模块')
  await click('添加实习经历模块')
  await click('从资料库导入')
  await $('.material-option').click()
  await snap('mobile-picker')
  await click('确认导入（1）')
  assert.equal(await page.getByLabel('公司名称', { exact: true }).inputValue(), '北岸出版社')
  await $('.save-state.saved').waitFor({ state: 'attached' })
  await snap('mobile-editor')
  await $('.back-link').click()
  await link('个人资料库')
  await $('.material-list li').first().waitFor()
  assert.equal(await $('.material-list li').count(), 6)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await snap('mobile-list')
  await page.getByRole('combobox', { name: '资料分类' }).selectOption('project')
  await click('编辑资料 门店盘点工具')
  assert.equal(await projects.first().inputValue(), '门店盘点工具')
  assert.equal(await page.getByLabel('开始时间', { exact: true }).innerText(), '2025.09')
  await click('结束时间')
  await page.getByRole('button', { name: '3月', exact: true }).waitFor()
  await snap('date-mobile')
  await page.keyboard.press('Escape')
  assert.equal(await page.getByLabel('结束时间', { exact: true }).innerText(), '2026.03')
  await click('添加一条项目描述')
  await fill('项目描述 2', '支持离线盘点')
  await click('上移项目描述 2')
  await snap('points-mobile')
  await click('删除项目描述 1')
  await click('确认删除')
  assert.equal(
    await page.getByLabel('项目描述', { exact: true }).inputValue(),
    '支持离线扫码，网络恢复后同步库存。',
  )
  await fill('项目名称', '资料库独立版本')
  await click('保存资料')
  await click('删除资料 周末公交地图')
  await click('确认删除')
  await page
    .getByRole('button', { name: '删除资料 周末公交地图', exact: true })
    .waitFor({ state: 'detached' })
  await page.setViewportSize({ width: 1366, height: 840 })
  await link('我的简历')
  await link('编辑 资料复用测试')
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await $('.photo-target img').getAttribute('src'), photo)
  await $('.project .module-name').click()
  assert.equal(await projects.first().inputValue(), '门店盘点工具 · 定制版')
  assert.equal(await projects.last().inputValue(), '周末公交地图')
  await snap('edited')
  await click('从资料库导入')
  await $('.material-option').first().waitFor()
  assert.equal(await $('.material-option').count(), 2)
  assert.equal(await $('.material-option:disabled').count(), 1)
  await click('取消')
  await click('添加专业技能模块')
  await fill('技能描述', '已有技能')
  await click('从资料库导入')
  await click('添加资料')
  await $('dialog').getByLabel('技能描述', { exact: true }).fill('新增技能')
  await click('保存资料')
  await click('确认导入（1）')
  assert.equal(await page.getByLabel('技能描述', { exact: true }).inputValue(), '已有技能')
  assert.equal(await page.getByLabel('技能描述 2', { exact: true }).inputValue(), '新增技能')
  await click('添加一条技能描述')
  await fill('技能描述 3', '第三个技能')
  await snap('skill-points')
  await $('.save-state.saved').waitFor()
  await page.reload({ waitUntil: 'networkidle' })
  await $('.skills .module-name').click()
  assert.deepEqual(await $('.point-row textarea').evaluateAll((nodes) => nodes.map((el) => el.value)), [
    '已有技能',
    '新增技能',
    '第三个技能',
  ])
  await $('.save-state.saved').waitFor()
  await $('.back-link').click()
  await link('个人资料库')
  const doc = blank('批量导入测试', 'classic')
  const empty = blank('空白简历', 'classic')
  Object.assign(doc.info, { name: '陈晓星', job: '前端开发', photo })
  const project = { project: '长途公交地图', role: '前端开发', detail: '支持多次换乘。\n新增离线地图。' }
  doc.sections = [
    section(
      'project',
      entry(project),
      entry({ project: '社区图书馆', detail: '扫码借还书' }),
      entry(project),
    ),
    section('intern', entry({ company: '东城图书馆', role: '助理' })),
    { ...section('award', entry({ name: '比赛一等奖' })), visible: false },
  ]
  for (const value of [doc, empty])
    assert.ok((await page.request.post(url + 'api/resumes', { data: { doc: value } })).ok())
  const list = async () => (await page.request.get(url + 'api/materials')).json()
  const before = await list()
  const check = (name) => page.getByRole('checkbox', { name, exact: true })
  const source = page.getByRole('combobox', { name: '选择简历' })
  const select = async (value) => {
    await source.locator('option[value="' + value.id + '"]').waitFor({ state: 'attached' })
    await source.selectOption(value.id)
  }
  await click('从已有简历导入')
  await select(doc)
  assert.equal(await $('.import-row.duplicate').count(), 2)
  assert.equal(await $('.import-row input:disabled').count(), 2)
  await check('全选').check()
  assert.equal(await $('.import-row input:checked').count(), 4)
  await select(empty)
  await $('dialog').getByText('这份简历还没有可导入的资料。').waitFor()
  await select(doc)
  assert.equal(await $('.import-row input:checked').count(), 0)
  await check('全选项目经历').check()
  assert.equal(await $('.import-row input:checked').count(), 2)
  assert.ok(await check('全选').evaluate((node) => node.indeterminate))
  await page.getByRole('button', { name: '展开详情', exact: true }).first().click()
  await snap('bulk')
  await check('显示隐藏模块（1 条）').check()
  await check('选择比赛一等奖').check()
  await check('显示隐藏模块（1 条）').uncheck()
  await check('选择陈晓星').check()
  await page.setViewportSize({ width: 375, height: 780 })
  await snap('bulk-mobile')
  assert.ok(
    await $('dialog').evaluate(
      (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    ),
  )
  // Another tab saves one selected item while the dialog is still open.
  assert.ok(
    (
      await page.request.post(url + 'api/materials', { data: { item: newMaterial('project', project) } })
    ).ok(),
  )
  await click('确认导入（3）')
  await $('.toast').filter({ hasText: '已导入 2 条资料，跳过 3 条重复资料' }).waitFor()
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await $('.material-list li').count(), before.length + 3)
  const after = await list()
  assert.equal(after.filter((m) => m.data.project === project.project).length, 1)
  assert.equal(after.filter((m) => m.data.name === '陈晓星').length, 1)
  assert.equal(
    after.filter((m) => m.data.company === '东城图书馆' || m.data.name === '比赛一等奖').length,
    0,
  )
  assert.deepEqual((await (await page.request.get(url + 'api/resumes/' + doc.id)).json()).doc, doc)
  await click('从已有简历导入')
  await select(doc)
  assert.equal(await $('.import-row.duplicate').count(), 5)
  await check('全选').check()
  await click('确认导入（1）')
  await $('dialog').waitFor({ state: 'detached' })
  await click('从已有简历导入')
  await select(doc)
  await $('dialog').getByText('全部重复，无需导入').waitFor()
  assert.ok(await check('全选').isDisabled())
  await click('取消')
  assert.equal((await list()).length, before.length + 4)
  console.log('Material library and import checks passed.')
}
