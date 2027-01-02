import { blank, entry, fieldsOf, modules, section, type Info, type Kind, type Resume } from './model.ts'

const aliases: Record<Kind, string[]> = {
  education: [
    '教育经历',
    '教育情况',
    '学历背景',
    '学习经历',
    '学历信息',
    '教育',
    'education',
    'educational background',
    'academic background',
  ],
  work: [
    '工作经验',
    '职业经历',
    '职业经验',
    '工作履历',
    '工作背景',
    '任职经历',
    '工作实践',
    'experience',
    'work experience',
    'employment history',
    'professional experience',
    'employment',
  ],
  intern: [
    '实习',
    '实习经验',
    '实习实践',
    '实习履历',
    'internship',
    'internships',
    'internship experience',
  ],
  project: [
    '项目经验',
    '项目实践',
    '个人项目',
    '项目展示',
    '相关项目',
    '项目',
    'projects',
    'project experience',
    'selected projects',
    'personal projects',
  ],
  skills: [
    '技能',
    '个人技能',
    '技术能力',
    '技能特长',
    '专业能力',
    '技能清单',
    '技能证书',
    '专业技能与证书',
    '语言能力',
    '技术栈',
    '技术专长',
    '技能与特长',
    'skills',
    'technical skills',
    'skills & interests',
    'core competencies',
  ],
  summary: [
    '个人总结',
    '个人简介',
    '自我介绍',
    '自我评估',
    '个人优势',
    '个人评价',
    '个人概述',
    '关于我',
    'summary',
    'professional summary',
    'profile',
    'about me',
    'objective',
  ],
  award: [
    '荣誉奖项',
    '荣誉奖励',
    '荣誉证书',
    '获奖经历',
    '奖项荣誉',
    '获奖荣誉',
    '荣誉与奖励',
    '奖项',
    '证书',
    '资格证书',
    'awards',
    'honors',
    'honors & awards',
    'certificates',
    'certifications',
  ],
  paper: ['论文发表', '学术成果', '发表论文', '论文成果', 'publications'],
  research: ['科研项目', '研究经历', '科研经验', 'research', 'research experience'],
  other: [
    '校园经历',
    '社团经历',
    '志愿经历',
    '社会实践',
    '实践经历',
    '校园活动',
    '课外活动',
    '其他经历',
    '其他信息',
    '其他',
    'activities',
    'volunteering',
    'volunteer experience',
    'additional information',
  ],
}
function cleanTitle(text: string) {
  return text
    .toLowerCase()
    .replace(/^[\d.\s、]+/, '')
    .replace(/[\s:：/|｜·\-【】\[\]•]+/g, '')
}
const headings = new Map<string, Kind>()
for (const kind of Object.keys(aliases) as Kind[])
  for (const name of [modules[kind].name, ...aliases[kind]]) headings.set(cleanTitle(name), kind)
function heading(text: string) {
  if (text.length > 64) return
  return (
    headings.get(cleanTitle(text)) ??
    headings.get(cleanTitle(text.replace(/^([\u3400-\u9fff\s]+)[ /|｜]+[a-zA-Z &]+$/, '$1')))
  )
}

export type Fragment = { text: string; x: number; y: number; w: number; h: number }

// Noto Sans CJK shares glyphs between radicals and Han characters. These
// pairs cover glyphs whose simplified Chinese forms NFKC doesn't recover.
const radicalForms = new Map(
  [
    '⺂乛 ⺃乚 ⺅亻 ⺉刂 ⺋㔾 ⺏尣 ⺐尢 ⺒巳 ⺓幺 ⺔彑 ⺕彐 ⺖忄 ⺘扌 ⺙攵 ⺛旡 ⺞歺 ⺠民 ⺡氵 ⺣灬 ⺤爫',
    '⺦丬 ⺨犭 ⺭礻 ⺯糹 ⺰纟 ⺱罓 ⺳㓁 ⺹耂 ⺺肀 ⺾艹 ⻂衤 ⻅见 ⻆角 ⻈讠 ⻉贝 ⻋车 ⻌辶 ⻐钅 ⻑長 ⻒镸',
    '⻓长 ⻔门 ⻖阝 ⻘青 ⻙韦 ⻚页 ⻛风 ⻜飞 ⻝食 ⻟飠 ⻠饣 ⻢马 ⻣骨 ⻤鬼 ⻥鱼 ⻦鸟 ⻧卤 ⻨麦 ⻩黄 ⻪黾',
    '⻫斉 ⻬齐 ⻮齿 ⻯竜 ⻰龙 ⻱龜 ⻲亀 ⼾户',
  ]
    .join(' ')
    .split(' ')
    .map(([radical, han]) => [radical, han]),
)

function normalizeRadicals(text: string) {
  // Preserve non-radical content such as numbered points (①) and units (㎞).
  return text.replace(/\p{Radical}/gu, (char) => radicalForms.get(char) ?? char.normalize('NFKC'))
}

// PDF.js can return "⼯" and "作经历" as separate fragments. Reassemble
// adjacent text before looking for headings, but keep the column gutter.
function pageRows(items: Fragment[]) {
  const rows: Fragment[][] = []
  for (const fragment of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = rows.at(-1)
    if (last && Math.abs(last[0].y - fragment.y) <= Math.max(2, Math.min(last[0].h, fragment.h) * 0.42))
      last.push(fragment)
    else rows.push([fragment])
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x)
    const runs: Fragment[] = []
    for (const [i, part] of row.entries()) {
      const prev = row[i - 1]
      const gap = prev ? part.x - prev.x - prev.w : Infinity
      const run = runs.at(-1)
      const text = normalizeRadicals(part.text)
      if (!run || gap > part.h * 0.65) runs.push({ ...part, text })
      else {
        if (gap > part.h * 0.14 || /^[•·▪–*-]$/.test(prev.text)) run.text += ' '
        run.text += text
        run.w = part.x + part.w - run.x
      }
    }
    return runs
  })
}

function lines(rows: Fragment[][]) {
  const rightEdge = rows.flat().reduce((max, item) => Math.max(max, item.x + item.w), 0)
  const result: string[] = []
  let previous: { text: string; left: number; y: number; h: number; right: number } | undefined
  for (const row of rows) {
    const text = row
      .map((part) => part.text)
      .join('\t')
      .trim()
    const { x, y, h } = row[0]
    const last = row[row.length - 1]
    // A printed point can wrap onto several visually aligned lines. Only
    // join continuations at the column edge, never a new heading or list item.
    if (
      previous &&
      (previous.text.length >= 8 || bullet.test(previous.text)) &&
      // CJK line breaking can move two characters to the next line to keep
      // punctuation with its preceding character, even without a bullet.
      rightEdge - previous.right < h * 2.1 &&
      Math.abs(h - previous.h) < 1 &&
      y - previous.y < h * 2.1 &&
      Math.abs(x - previous.left) < h * 1.3 &&
      (!/[。！？；.!?;]$/.test(previous.text) || (bullet.test(previous.text) && x > previous.left + 2)) &&
      !heading(previous.text) &&
      !period.test(previous.text) &&
      !heading(text) &&
      !bullet.test(text) &&
      !period.test(text) &&
      !text.includes('\t')
    ) {
      const space =
        (/[a-z0-9]$/i.test(previous.text) && /^[\p{L}\d]/u.test(text)) ||
        (/\p{L}$/u.test(previous.text) && /^[a-z0-9]/i.test(text))
          ? ' '
          : ''
      result[result.length - 1] += space + text
    } else result.push(text)
    previous = { text, left: x, y, h, right: last.x + last.w }
  }
  return result
}

// A real second column has section headings of its own and a clear gutter.
// A left margin containing only dates or section names stays part of each line.
export function pageText(fragments: Fragment[], width: number) {
  const rows = pageRows(fragments)
  const parts = rows.flat()
  const labels = parts.filter((p) => heading(p.text))
  const split = labels.find(
    (r) =>
      r.x > width * 0.28 &&
      r.x < width * 0.7 &&
      labels.some((l) => l.x < r.x - width * 0.2) &&
      parts.filter((p) => p.x < r.x - 6 && p.x + p.w > r.x - 2).length <= 1,
  )
  if (split) {
    const boundary = split.x - 6
    const leftCount = fragments.filter((p) => p.x < boundary).length
    if (leftCount > 3 && fragments.length - leftCount > 3) {
      const column = (include: (part: Fragment) => boolean) =>
        lines(rows.map((row) => row.filter(include)).filter((row) => row.length))
      const columns = [column((p) => p.x < boundary), column((p) => p.x >= boundary)]
      if (heading(columns[0][0]) && !heading(columns[1][0])) columns.reverse()
      return columns.flat().join('\n')
    }
  }
  return lines(rows).join('\n')
}

const email = /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/
const phone = /(?:\+?\d{1,3}[ -]?)?(?:1[3-9]\d[ -]?\d{4}[ -]?\d{4}|\(?\d{3,4}\)?[ -]\d{3,4}[ -]\d{4})(?!\d)/
const site = /(?:https?:\/\/|www\.|github\.com\/|linkedin\.com\/)[^\s|｜，]+/i
const labelKeys: Record<string, keyof Info> = {
  姓名: 'name',
  name: 'name',
  求职意向: 'job',
  意向岗位: 'job',
  应聘岗位: 'job',
  求职岗位: 'job',
  目标岗位: 'job',
  职位: 'job',
  job: 'job',
  position: 'job',
  地址: 'city',
  所在地: 'city',
  现居地: 'city',
  现居: 'city',
  城市: 'city',
  意向城市: 'city',
  工作地点: 'city',
  location: 'city',
  工作年限: 'experience',
  工作经验: 'experience',
  个人网站: 'website',
  个人主页: 'website',
  手机: 'phone',
  电话: 'phone',
  联系电话: 'phone',
  手机号: 'phone',
  联系方式: 'phone',
  邮箱: 'email',
  电子邮箱: 'email',
  email: 'email',
  phone: 'phone',
}
const labels = new RegExp('(' + Object.keys(labelKeys).join('|') + ')\\s*[:：·]', 'gi')
const separators = /\t+|[|｜丨]|\s{2,}/
const city =
  /^(?:北京|上海|天津|重庆|深圳|杭州|广州|南京|武汉|西安|成都|苏州|长沙|厦门|青岛|合肥|济南|郑州|福州|无锡|东莞|宁波|大连|珠海|佛山|沈阳|南昌|昆明|香港|[\u4e00-\u9fa5]{2,6}市)市?$/
function parseInfo(info: Info, raw: string[]) {
  const rest: string[] = []
  function put(key: keyof Info, value: string) {
    const text = value.trim()
    if (!text) return
    if (!info[key] && text.length <= (key === 'name' ? 48 : 120)) info[key] = text
    else if (info[key] !== text) rest.push(text)
  }
  for (const line of raw) {
    if (
      /^(?:个人简历|求职简历|简历|基本信息|个人信息|个人资料|联系信息|联系方式|resume|curriculumvitae|contact|personalinformation)$/i.test(
        cleanTitle(line),
      )
    )
      continue
    const chunks = line.replace(labels, '\t$1：').split(separators)
    for (let part of chunks) {
      part = part.trim()
      if (!part) continue
      const labeled = part.match(/^([^：:]+)[：:]\s*(.*)$/)
      const key =
        labeled && Object.hasOwn(labelKeys, labeled[1].toLowerCase())
          ? labelKeys[labeled[1].toLowerCase()]
          : undefined
      if (key) part = labeled![2]
      for (const [field, pattern] of [
        ['email', email],
        ['phone', phone],
        ['website', site],
      ] as const) {
        const matched = part.match(pattern)
        if (matched) {
          put(field, matched[0])
          part = part.replace(matched[0], '').trim()
        }
      }
      part = part.replace(/^[·•\s,，:：-]+|[·•\s,，:：-]+$/g, '').trim()
      if (!part) continue
      if (key && !info[key]) {
        put(key, part)
        continue
      }
      if (city.test(part)) {
        put('city', part)
        continue
      }
      if (/^(?:应届[毕业]*生|\d+\s*年(?:工作)?经验)$/.test(part)) {
        put('experience', part)
        continue
      }
      const name = part.replace(/(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g, '')
      if (
        !info.name &&
        ((/^[\u3400-\u9fff]{2,4}$/.test(name) &&
          !/(经理|开发|工程师|设计师|实习生|大学|学院|简历)$/.test(name)) ||
          /^[A-Z][a-zA-Z'-]+(?: [A-Z][a-zA-Z'-]+){1,3}$/.test(name))
      ) {
        put('name', name)
      } else if (
        !info.job &&
        part.length < 60 &&
        /(?:工程师|开发|经理|产品|设计|实习生|运营|顾问|前端|后端|算法|测试|专员|研究员|分析师|engineer|developer|designer|manager|analyst)/i.test(
          part,
        )
      )
        put('job', part)
      else rest.push(part)
    }
  }
  if (
    rest.length &&
    rest.join(' · ').length <= 120 &&
    (info.name || info.job || info.email || info.phone)
  ) {
    info.extra = rest.join(' · ')
    return []
  }
  return rest
}

const period =
  /(?:19|20)\d{2}(?:[年.\/-]\s*(?:0?[1-9]|1[0-2])月?)?\s*(?:[-—–~～－至到]+|to)\s*(?:至今|现在|今|present|now|(?:19|20)\d{2}(?:[年.\/-]\s*(?:1[0-2]|0?[1-9])月?)?年?)/i
const singleDate = /(?:19|20)\d{2}(?:[年.\/-](?:1[0-2]|0?[1-9])月?)?年?/
const bullet = /^[•●○◦∙‣▪▫·◆*■–-]|^\d{1,2}[、.)]/
type Data = Record<string, string>
function addText(data: Data, text: string) {
  if (text) data.detail = [data.detail, text].filter(Boolean).join('\n')
}
function headerData(kind: Kind, text: string, data: Data) {
  // Some exporters leave only one space between columns. Keep English
  // organization names intact and split only at recognizable boundaries.
  const separated =
    kind === 'education'
      ? text.replace(/(大学|学院|学校|中学|研究院|University|College) +/i, '$1\t')
      : kind === 'work' || kind === 'intern'
        ? text.replace(/(公司|集团|事务所|银行|科技|工作室) +/, '$1\t')
        : kind === 'project'
          ? text.replace(/ +(?=[^\s]{0,9}(?:负责人|开发|工程师|成员|设计师|组长)$)/, '\t')
          : text
  const parts = separated
    .replace(/^[\s|｜·-]+|[\s|｜·-]+$/g, '')
    .split(separators)
    .map((v) => v.trim())
    .filter(Boolean)
  const key =
    kind === 'education'
      ? 'school'
      : kind === 'project'
        ? 'project'
        : kind === 'intern' || kind === 'work'
          ? 'company'
          : 'name'
  const title = parts.shift() || ''
  if (!data[key] && title) data[key] = title
  else if (title) parts.unshift(title)
  const meta = parts.join(' · ')
  if (kind === 'education') {
    const degree = meta.match(
      /本科|学士|硕士研究生|博士研究生|硕士|博士|大专|专科|研究生|bachelor|master|ph\.?d/i,
    )?.[0]
    if (degree) data.degree = degree
    const major = (degree ? meta.replace(degree, '') : meta).replace(/^[\s·,，]+|[\s·,，]+$/g, '')
    if (major) data.major = major
  } else if (meta) {
    const second = kind === 'paper' ? 'journal' : kind === 'award' ? 'level' : 'role'
    if (Object.hasOwn(fieldsOf(kind), second)) data[second] = meta
    else addText(data, meta)
  }
}

function parseItems(kind: Kind, lines: string[]) {
  if (kind === 'skills' || kind === 'summary') return [entry({ detail: lines.join('\n') })]
  const rows: Data[] = []
  let data: Data = {}
  const flush = () => {
    if (Object.keys(data).length) rows.push(data)
    data = {}
  }
  const labels: Record<string, string> = {
    学校: 'school',
    学校名称: 'school',
    学历: 'degree',
    专业: 'major',
    公司: 'company',
    公司名称: 'company',
    公司名: 'company',
    实习岗位: 'role',
    职位: 'role',
    岗位: 'role',
    项目名称: 'project',
    项目: 'project',
    担任角色: 'role',
    项目角色: 'role',
    角色: 'role',
    项目链接: 'link',
    获奖名称: 'name',
    奖项名称: 'name',
  }
  const short = (v: string) => v.length <= 110 && !/[。；！？]/.test(v) && !bullet.test(v)
  for (const [i, line] of lines.entries()) {
    const oneDate = kind === 'award' || kind === 'paper'
    const date = line.match(oneDate ? singleDate : period)?.[0]
    const body = (date ? line.replace(date, '\t') : line).trim()
    const pair = body.match(/^([^：:]{1,8})[：:]\s*(.+)$/)
    const field = pair && labels[pair[1]]
    if (date && short(body)) {
      if (data.start || data.detail) flush()
      if (oneDate) data.start = date
      else {
        const start = date.match(
          /^(?:19|20)\d{2}(?:[年.\/-]\s*(?:1[0-2]|0?[1-9])月?)?(?=\s*(?:[-—–~～－至到]|to))/i,
        )?.[0]
        if (start) {
          data.start = start
          data.end = date.slice(start.length).replace(/^\s*(?:[-—–~～－到]+|至(?!今)|to)\s*/i, '')
        } else addText(data, date)
      }
      if (!body) continue
    } else if (date) {
      addText(data, line)
      continue
    }
    if (field && Object.hasOwn(fieldsOf(kind), field)) {
      if (data[field] && ['school', 'company', 'project', 'name'].includes(field)) flush()
      data[field] = pair![2]
      continue
    }
    if ((kind === 'project' || kind === 'paper') && !data.link && body.match(site)?.[0] === body) {
      data.link = body
      continue
    }
    const startsItem =
      short(body) &&
      (separators.test(body) ||
        /(?:公司|大学|学院|研究院|集团)$/.test(body) ||
        (lines[i + 1] &&
          period.test(lines[i + 1]) &&
          /^(?:|.*(?:负责人|个人项目|组长|工程师|开发|成员|经理))$/.test(
            lines[i + 1].replace(period, '').trim(),
          )))
    if (!date && startsItem && data.detail) flush()
    const hasTitle = data.school || data.project || data.company || data.name
    const subTitle =
      hasTitle &&
      !data.role &&
      !data.major &&
      !data.detail &&
      body.length < 40 &&
      ((kind === 'education' && /本科|学士|硕士|博士|大专|专科|专业/.test(body)) ||
        /工程师|设计师|实习生|经理|开发|负责人|个人项目|组长|成员|研究员|专员|助理/.test(body))
    if (date || (!hasTitle && !data.detail && short(body)) || (subTitle && short(body)))
      headerData(kind, body, data)
    else addText(data, line)
  }
  flush()
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (
        key !== 'detail' &&
        (row[key].length > (key === 'start' || key === 'end' ? 24 : 180) ||
          !Object.hasOwn(fieldsOf(kind), key))
      ) {
        addText(row, row[key])
        delete row[key]
      }
    }
  }
  return rows.map((row) => entry(row))
}

export function parseResumeText(text: string, title: string): Resume {
  const doc = blank(title.trim() || '导入的简历', 'classic')
  const header: string[] = []
  const blocks = new Map<Kind, string[]>()
  let current: Kind | undefined
  for (const value of normalizeRadicals(text).split(/\r\n?|\n/)) {
    const line = value.trim()
    if (!line || /^(?:第\s*\d+\s*页(?:\s*共\s*\d+\s*页)?|page \d+(?: of \d+)?|\d+\s*\/\s*\d+)$/i.test(line))
      continue
    const segments = line.split(/[:：\t]/)
    if (!current && /^工作经验[：:]\s*\d+\s*年/.test(line)) {
      header.push(line)
      continue
    }
    const kind = heading(line) ?? (segments.length > 1 ? heading(segments[0]) : undefined)
    if (kind && (kind !== current || (heading(line) && cleanTitle(line) === modules[kind].name))) {
      current = kind
      if (!blocks.has(kind)) blocks.set(kind, [])
      if (!heading(line)) {
        const extra = line.slice(segments[0].length + 1).trim()
        if (extra) blocks.get(kind)!.push(extra)
      }
    } else if (current) blocks.get(current)!.push(line)
    else header.push(line)
  }
  const rest = parseInfo(doc.info, header)
  for (const [kind, lines] of blocks) {
    if (lines.length) doc.sections.push(section(kind, ...parseItems(kind, lines)))
  }
  if (rest.length) {
    const extra = entry({ detail: rest.join('\n') })
    const existing = doc.sections.find((s) => s.kind === 'other')
    if (existing) existing.items.unshift(extra)
    else doc.sections.push(section('other', extra))
  }
  return doc
}
