export const modules = {
  education: {
    name: '教育背景',
    fields: { school: '学校名称', major: '专业', degree: '学历', detail: '在校经历' },
  },
  intern: { name: '实习经历', fields: { company: '公司名称', role: '实习岗位', detail: '实习内容' } },
  work: { name: '工作经历', fields: { company: '公司名称', role: '职位名称', detail: '工作内容与成果' } },
  project: {
    name: '项目经历',
    fields: { project: '项目名称', role: '担任角色', link: '项目链接', detail: '项目描述' },
  },
  skills: { name: '专业技能', fields: { detail: '技能描述' } },
  other: { name: '相关经历', fields: { name: '组织或活动名称', role: '担任角色', detail: '经历描述' } },
  paper: {
    name: '论文期刊',
    fields: { name: '论文标题', journal: '期刊 / 会议', link: '论文链接', detail: '发表情况' },
  },
  research: { name: '科研经历', fields: { name: '课题名称', role: '担任角色', detail: '研究内容与成果' } },
  award: { name: '获奖情况', fields: { name: '奖项名称', level: '级别 / 颁发机构', detail: '获奖说明' } },
  summary: { name: '自我评价', fields: { detail: '个人概述' } },
}
export type Kind = keyof typeof modules
export const kinds = Object.keys(modules) as Kind[]
export function fieldsOf(kind: Kind): Record<string, string> {
  const { detail, ...rest } = modules[kind].fields
  if (kind === 'skills' || kind === 'summary') return { detail }
  const dates =
    kind === 'paper' || kind === 'award'
      ? ({ start: '时间' } as const)
      : { start: '开始时间', end: '结束时间' }
  return { ...rest, ...dates, detail } as Record<string, string>
}

export const basicFields = {
  name: '姓名',
  job: '求职意向',
  phone: '手机号码',
  email: '电子邮箱',
  city: '所在城市',
  experience: '工作年限',
  website: '个人网站',
  extra: '补充信息',
}
export type Info = Record<keyof typeof basicFields | 'photo', string>
export interface Entry {
  id: string
  data: Record<string, string>
}
export interface Section {
  kind: Kind
  visible: boolean
  items: Entry[]
}
export const templates = {
  classic: { name: '经典专业', color: '#3157a1', marker: '•', desc: '分区清晰，突出工作与项目成果' },
  // Keep the two persisted IDs so existing SQLite and JSON documents open unchanged.
  register: { name: '侧栏索引', color: '#803d32', marker: '–', desc: '模块名靠左，与首条经历对齐' },
  banner: { name: '双栏履历', color: '#20534f', marker: '▪', desc: '左栏放教育与技能，右栏写经历' },
  letterpress: { name: '黑白单栏', color: '#191919', marker: '•', desc: '机构与职位分行，日期靠右' },
  chronicle: { name: '左栏编年', color: '#29475d', marker: '•', desc: '左侧查时间，右侧读经历' },
  modern: { name: '清新简约', color: '#0c897e', marker: '•', desc: '居中抬头，轻盈的线条与留白' },
  elegant: { name: '雅致商务', color: '#a36236', marker: '▪', desc: '衬线标题，搭配柔和的分区底色' },
  timeline: { name: '时光脉络', color: '#136b85', marker: '–', desc: '时间在前，沿纵线展示成长经历' },
  academic: { name: '学术素雅', color: '#323a49', marker: '•', desc: '居中衬线标题与双线分区' },
}
export type Template = keyof typeof templates
export const templateKeys = Object.keys(templates) as Template[]
export const fontOptions = {
  sans: '无衬线 · 黑体',
  serif: '衬线 · 宋体',
  kai: '楷体',
  fang: '仿宋',
}
export const presets = {
  紧凑: { size: 14, spacing: 1.45, gap: 14, margin: 34 },
  标准: { size: 15, spacing: 1.65, gap: 22, margin: 46 },
  舒展: { size: 16, spacing: 1.8, gap: 28, margin: 52 },
}
export const defaults = { ...presets.标准, font: 'sans' as const, autoFit: false, headingScale: 1.28 }
export interface Metrics {
  size: number
  spacing: number
  gap: number
  margin: number
}
export interface Layout extends Metrics {
  font: keyof typeof fontOptions
  autoFit?: boolean
  headingScale?: number
  color: string
  template: Template
}
export interface Resume {
  id: string
  title: string
  edited: number
  starred: boolean
  example?: boolean
  info: Info
  sections: Section[]
  layout: Layout
}

export function uid() {
  return crypto.randomUUID()
}
// Strip list decoration at the start of each row, never inline punctuation,
// numbered steps, negative values or the newlines separating editable rows.
export function detailText(value: string) {
  return value.replace(/^[^\S\r\n]*(?:[•●○◦∙‣▪▫·][^\S\r\n]*|[-*–][^\S\r\n]+)+/gm, '')
}
export function copyEntryData(data: Entry['data']) {
  return data.detail ? { ...data, detail: detailText(data.detail) } : { ...data }
}
export function entry(data: Entry['data'] = {}): Entry {
  return { id: uid(), data: copyEntryData(data) }
}
export function section(kind: Kind, ...items: Entry[]): Section {
  return { kind, visible: true, items: items.length ? items : [entry()] }
}
export function blank(title: string, template: Template): Resume {
  return {
    id: uid(),
    title,
    edited: Date.now(),
    starred: false,
    info: {
      name: '',
      job: '',
      phone: '',
      email: '',
      city: '',
      experience: '',
      website: '',
      extra: '',
      photo: '',
    },
    layout: { ...defaults, template, color: templates[template].color },
    sections: [],
  }
}

export function toggleSection(sections: Section[], kind: Kind) {
  const target = sections.find((s) => s.kind === kind)
  if (!target) return [...sections, section(kind)]
  return sections.map((s) => (s === target ? { ...s, visible: !s.visible } : s))
}

export function move<T>(list: T[], at: number, to: number): T[] {
  if (to < 0 || to >= list.length || at === to || at < 0 || at >= list.length) return list
  const result = list.slice()
  result.splice(to, 0, ...result.splice(at, 1))
  return result
}

export function filled(item: Entry) {
  return Object.values(item.data).some((v) => v.trim() !== '')
}
export function hasContent(doc: Resume) {
  return (
    Object.values(doc.info).some((v) => v.trim()) ||
    doc.sections.some((s) => s.visible && s.items.some(filled))
  )
}

export function filterDocs(docs: Resume[], query: string, order: string, starred: boolean) {
  const term = query.trim().toLowerCase()
  return docs
    .filter(
      (d) =>
        (!starred || d.starred) &&
        [d.title, d.info.job, d.info.name].some((v) => v.toLowerCase().includes(term)),
    )
    .sort((a, b) =>
      order === 'name'
        ? a.title.localeCompare(b.title, 'zh-CN', { numeric: true })
        : order === 'old'
          ? a.edited - b.edited
          : b.edited - a.edited,
    )
}
export function uniqueTitle(docs: Resume[], base: string) {
  let title = base
  let n = 2
  while (docs.some((d) => d.title === title)) title = base + ' (' + n++ + ')'
  return title
}
export function relativeTime(edited: number, now: number) {
  const mins = Math.floor((now - edited) / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return mins + ' 分钟前'
  if (mins < 1440) return Math.floor(mins / 60) + ' 小时前'
  if (mins < 10080) return Math.floor(mins / 1440) + ' 天前'
  return new Date(edited).toLocaleDateString('zh-CN')
}
