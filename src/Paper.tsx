import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Mail, MapPin, Phone, BriefcaseBusiness, Globe2 } from 'lucide-react'
import {
  defaults,
  detailText,
  filled,
  hasContent,
  modules,
  templates,
  type Resume,
  type Info,
  type Metrics,
  type Layout,
} from './model'
import { fitOnePage } from './fit'
import './paper.css'

const width = 794
const height = 1122

function Profile({ info }: { info: Partial<Info> }) {
  const photo = info.photo && <img className="profile-photo" src={info.photo} alt="证件照" />
  return (
    <div className="profile">
      <div className="profile-main">
        {info.name && <div className="paper-name">{info.name}</div>}
        {info.job && (
          <div className="paper-job">
            <span>求职意向 · </span>
            {info.job}
          </div>
        )}
        <Contacts info={info} />
      </div>
      {photo}
    </div>
  )
}

function Contacts({ info }: { info: Partial<Info> }) {
  const items = [
    [Phone, info.phone],
    [Mail, info.email],
    [MapPin, info.city],
    [BriefcaseBusiness, info.experience],
    [Globe2, info.website],
  ] as const
  return (
    <div className="contacts">
      {items.map(
        ([Icon, v], i) =>
          v && (
            <span key={i}>
              <Icon size="1em" />
              {v}
            </span>
          ),
      )}
      {info.extra && <span>{info.extra}</span>}
    </div>
  )
}

type Block = {
  node?: ReactNode
  line?: string
  bullet?: 'manual' | 'automatic' | 'continued'
  label?: string
  before: number | 'section' | 'entry' | 'first' | 'point'
  keep?: boolean
}
type Page = { main: Block[]; side?: Block[] }

function contentOf(doc: Resume, splitHeader = false): Page {
  const { info, layout } = doc
  const sections = doc.sections.filter((s) => s.visible && s.items.some(filled))
  const sidebar = new Set(['education', 'skills', 'award'])
  const hasSide = sections.some((s) => sidebar.has(s.kind))
  const hasMain = sections.some((s) => !sidebar.has(s.kind))
  // Column assignment affects the paper only. Preserve user order within each column.
  const main: Block[] = []
  const side: Block[] | undefined =
    layout.template === 'banner' && !splitHeader && hasSide && hasMain ? [] : undefined
  if (splitHeader) {
    const { name, job, photo, ...contacts } = info
    if (name || job || photo) main.push({ node: <Profile info={{ name, job, photo }} />, before: 0 })
    for (const [key, value] of Object.entries(contacts)) {
      if (value) main.push({ node: <Contacts info={{ [key]: value }} />, before: 6 })
    }
  } else if (Object.values(info).some((v) => v.trim())) {
    const header = side ?? main
    header.push({ node: <Profile info={info} />, before: 0 })
  }
  for (const s of sections) {
    const items = s.items.filter(filled)
    const blocks = side && sidebar.has(s.kind) ? side : main
    const label = modules[s.kind].name
    const first = blocks.length
    if (layout.template !== 'register') {
      blocks.push({ node: <div className="section-title">{label}</div>, before: 'section', keep: true })
    }
    items.forEach(({ data: d }, idx) => {
      const points = detailText(d.detail || '')
        .split(/\r\n?|\n/)
        .filter((line) => line.trim())
      const title = d.school || d.company || d.project || d.name
      const role = [d.major, d.degree, d.role, d.journal, d.level].filter(Boolean).join(' · ')
      const dates = [d.start, d.end].filter(Boolean).join(' – ')
      const meta = title || role || dates
      const before = idx ? 'entry' : 'first'
      if ((title?.length || 0) + role.length > 130) {
        if (title)
          blocks.push({
            node: (
              <div className="item-title">
                <strong>{title}</strong>
              </div>
            ),
            before,
            keep: !!role,
          })
        if (role)
          blocks.push({
            node: (
              <div className="item-title">
                <span>{role}</span>
              </div>
            ),
            before: title ? 3 : before,
          })
        if (dates)
          blocks.push({
            node: (
              <div className="item-title">
                <time>{dates}</time>
              </div>
            ),
            before: 2,
          })
      } else if (meta)
        blocks.push({
          node: (
            <div className="item-title">
              {title && <strong>{title}</strong>}
              {role && <span>{role}</span>}
              {dates && <time>{dates}</time>}
            </div>
          ),
          before,
          keep: !!(points.length || d.link),
        })
      if (d.link)
        blocks.push({
          node: <div className="item-link">{d.link}</div>,
          before: meta ? 1 : before,
          keep: !!points.length,
        })
      points.forEach((line, i) => {
        const marked =
          /^\s*(?:[◆■▶►✓✔※★➤①-⑳]|—\s|[（(]\d+[）)]|\d+[、）)]|\d+[.．](?!\d)|[一二三四五六七八九十]+、)/.test(
            line,
          )
        blocks.push({
          line,
          bullet: marked ? 'manual' : 'automatic',
          before: i || meta || d.link ? 'point' : before,
        })
      })
    })
    // A margin heading and the first row must wrap and paginate as a single block.
    if (layout.template === 'register' && blocks[first]) {
      blocks[first].label = label
      blocks[first].before = 'section'
    }
  }
  return { main, side }
}

function Lines({ blocks, limit }: { blocks: Block[]; limit?: number }) {
  return blocks.slice(0, limit).map((b, i) => (
    <div
      className="block"
      key={i}
      style={{
        paddingTop: !i ? 0 : typeof b.before === 'number' ? b.before : 'var(--' + b.before + '-gap)',
      }}
    >
      {b.label && <div className="section-title">{b.label}</div>}
      {b.node ?? (
        <div className={b.bullet ? 'detail bullet ' + b.bullet : 'detail'}>{b.line || '\u00a0'}</div>
      )}
    </div>
  ))
}

function PageContent({ page, limit }: { page: Page; limit?: number }) {
  if (!page.side) return <Lines blocks={page.main} limit={limit} />
  return (
    <div className="paper-columns">
      <div className="side-column">
        <Lines blocks={page.side} limit={limit} />
      </div>
      <div className="main-column">
        <Lines blocks={page.main} limit={limit} />
      </div>
    </div>
  )
}

const fonts = {
  sans: 'Arial,"PingFang SC","Microsoft YaHei",sans-serif',
  serif: '"Times New Roman","Songti SC","SimSun",serif',
  kai: '"KaiTi","Kaiti SC","STKaiti",serif',
  fang: '"FangSong","STFangsong","SimSun",serif',
}

function metricStyles({ size, spacing, margin, gap }: Metrics) {
  return {
    '--paper-size': size + 'px',
    '--paper-spacing': String(spacing),
    '--gutter': margin + 'px',
    '--section-gap': gap + 'px',
    '--entry-gap': Math.round(gap * 0.6) + 'px',
    '--first-gap': Math.round(gap * 0.38) + 'px',
    '--point-gap': Math.round(gap * 0.18) + 'px',
  }
}

function sheetStyle(layout: Layout, metrics: Metrics = layout): CSSProperties {
  const { color, font, template } = layout
  const { marker } = templates[template]
  return {
    ...metricStyles(metrics),
    '--ink': color,
    '--point-marker': JSON.stringify(marker),
    '--point-indent': marker === '–' ? '1.18em' : '1em',
    '--heading-scale': (layout.headingScale ?? defaults.headingScale) + 'em',
    fontFamily: fonts[font],
  } as CSSProperties
}

// Measure real wrapped text at the same width as print. Changing custom properties
// on the offscreen sheet leaves both the document and its manual settings intact.
function measureFit(sheet: HTMLElement) {
  const last = sheet.lastElementChild
  if (!last) return
  const original = sheet.style.cssText
  const top = sheet.getBoundingClientRect().top
  try {
    return fitOnePage((metrics) => {
      for (const [name, value] of Object.entries(metricStyles(metrics)))
        sheet.style.setProperty(name, value)
      return last.getBoundingClientRect().bottom - top + metrics.margin <= height - 3
    })
  } finally {
    sheet.style.cssText = original
  }
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [available, setAvailable] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([target]) => setAvailable(target.contentRect.width))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return { ref, available }
}

export function Thumbnail({ doc, enlarged = false }: { doc: Resume; enlarged?: boolean }) {
  const page = contentOf(doc)
  const { ref, available } = useWidth()
  const measure = useRef<HTMLDivElement>(null)
  const [metrics, setMetrics] = useState<Metrics>()
  // A native dialog has no layout until showModal(). Wait for its first real width.
  const visible = available > 0
  useLayoutEffect(() => {
    setMetrics(visible && measure.current ? measureFit(measure.current) : undefined)
  }, [doc, visible])
  return (
    <div ref={ref} className="thumbnail" aria-hidden={!enlarged}>
      {doc.layout.autoFit && (
        <div className="measure" aria-hidden="true">
          <div className={'sheet ' + doc.layout.template} ref={measure} style={sheetStyle(doc.layout)}>
            <PageContent page={page} />
          </div>
        </div>
      )}
      <div
        className={'sheet ' + doc.layout.template}
        style={{ ...sheetStyle(doc.layout, metrics), transform: 'scale(' + available / width + ')' }}
      >
        {hasContent(doc) ? <PageContent page={page} limit={80} /> : <Skeleton />}
      </div>
    </div>
  )
}
function Skeleton() {
  return (
    <div className="skeleton">
      <div />
      <div />
      {[1, 2, 3, 4].map((n) => (
        <section key={n}>
          <b />
          <p />
          <p />
          <p />
        </section>
      ))}
    </div>
  )
}

// Measure at full A4 size, before applying screen zoom. A long paragraph is
// divided on actual browser line boundaries, including CJK line wrapping.
function paginate(source: HTMLElement, content: Block[], limit: number, widenAfter?: number) {
  const cells = Array.from(source.children) as HTMLElement[]
  const blocks = content.map((block, i) => ({
    ...block,
    before: parseFloat(getComputedStyle(cells[i]).paddingTop),
  }))
  const measureHeights = () =>
    cells.map((cell, i) => cell.getBoundingClientRect().height - blocks[i].before)
  let heights = measureHeights()
  const pages: Block[][] = [[]]
  let used = 0
  function next() {
    if (!used) return
    // Once the other column ends, rewrap the remaining text across the sheet.
    if (pages.length === widenAfter) {
      source.className = 'full-column'
      heights = measureHeights()
    }
    pages.push([])
    used = 0
  }
  function push(b: Block & { before: number }, h: number) {
    pages[pages.length - 1].push(b)
    used += (used ? b.before : 0) + h
  }
  blocks.forEach((block, i) => {
    let group = heights[i]
    for (let j = i; blocks[j].keep && j + 1 < blocks.length; j++) {
      const following = heights[j + 1]
      group += blocks[j + 1].before + (following <= limit * 0.65 ? following : 80)
    }
    if (used && used + block.before + group > limit && group <= limit) next()
    let h = heights[i]
    if (h <= limit && (!block.line || h <= limit * 0.65 || used + block.before + h <= limit)) {
      if (used && used + block.before + h > limit) next()
      push(block, heights[i])
      return
    }
    if (!block.line) {
      next()
      push(block, heights[i])
      return
    }
    const line = cells[i].lastElementChild!
    let chars = Array.from(block.line)
    let before = block.before
    let label = block.label
    let bullet = block.bullet
    const labelHeight = label ? cells[i].firstElementChild!.getBoundingClientRect().height : 0
    const lineHeight = () => Math.max(label ? labelHeight : 0, line.getBoundingClientRect().height)
    while (chars.length) {
      const space = limit - used - (used ? before : 0)
      let count = chars.length
      if (h > space) {
        let lo = 0,
          hi = chars.length
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2)
          line.textContent = chars.slice(0, mid).join('')
          if (lineHeight() <= space) lo = mid
          else hi = mid - 1
        }
        count = lo
      }
      if (count) {
        line.textContent = chars.slice(0, count).join('')
        push({ ...block, line: line.textContent, label, before, bullet }, lineHeight())
        if (bullet) bullet = 'continued'
        label = undefined
        chars = chars.slice(count)
      }
      if (chars.length) {
        next()
        before = 0
        // A hand-written number hangs outside the text only on the first page.
        if (block.bullet === 'manual' && bullet === 'continued')
          line.classList.replace('manual', 'continued')
        line.textContent = chars.join('')
        h = lineHeight()
      }
    }
    if (block.bullet === 'manual') line.classList.replace('continued', 'manual')
    line.textContent = block.line
  })
  return pages
}

function paginateContent(source: HTMLElement, page: Page, limit: number): Page[] {
  if (!page.side) return paginate(source, page.main, limit).map((main) => ({ main }))
  const left = source.querySelector<HTMLElement>('.side-column')!
  const right = source.querySelector<HTMLElement>('.main-column')!
  const side = paginate(left, page.side, limit)
  const main = paginate(right, page.main, limit)
  const paired = Math.min(side.length, main.length)
  const pages: Page[] = Array.from({ length: paired }, (_, i) => ({ side: side[i], main: main[i] }))
  if (side.length === main.length) return pages
  const [column, blocks] =
    side.length > main.length ? ([left, page.side] as const) : ([right, page.main] as const)
  const original = column.className
  try {
    const continued = paginate(column, blocks, limit, paired)
    return pages.concat(continued.slice(paired).map((main) => ({ main })))
  } finally {
    column.className = original
  }
}

export type PageReport = { pages: number; metrics: Metrics }
export function Paper({
  doc,
  zoom,
  onLayout,
}: {
  doc: Resume
  zoom: number
  onLayout: (report: PageReport) => void
}) {
  const { ref, available } = useWidth()
  const measure = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<Page[]>([{ main: [] }])
  const [metrics, setMetrics] = useState<Metrics>(doc.layout)
  const [oversized, setOversized] = useState<Resume | null>(null)
  const splitHeader = doc === oversized
  const content = contentOf(doc, splitHeader)
  const cls = 'sheet ' + doc.layout.template
  const style = sheetStyle(doc.layout, metrics)
  const visible = available > 0
  const scale = Math.min(1, available / width) * zoom
  useLayoutEffect(() => {
    const source = measure.current!
    if (!source.offsetWidth) return
    const fitted = doc.layout.autoFit && !splitHeader ? measureFit(source) : undefined
    const actual = fitted ?? doc.layout
    const limit = height - 2 * actual.margin - 2
    const profile = source.querySelector('.profile')
    if (!fitted && !splitHeader && profile && profile.getBoundingClientRect().height > limit) {
      setOversized(doc)
      return
    }
    const result = fitted ? [content] : paginateContent(source, content, limit)
    setMetrics(actual)
    setPages(result)
    onLayout({ pages: result.length, metrics: actual })
  }, [doc, onLayout, splitHeader, visible])
  return (
    <div className="pages" ref={ref}>
      <div className="measure" aria-hidden="true">
        <div className={cls} ref={measure} style={sheetStyle(doc.layout)}>
          <PageContent page={content} />
        </div>
      </div>
      {pages.map((page, i) => (
        <div key={i} className="page-frame" style={{ width: scale * width, height: scale * height }}>
          <article className={cls} style={{ ...style, transform: 'scale(' + scale + ')' }}>
            {page.main.length || page.side?.length ? (
              <PageContent page={page} />
            ) : (
              <div className="empty-paper">
                <Skeleton />
                <span>填写信息后，简历将在这里实时显示</span>
              </div>
            )}
          </article>
        </div>
      ))}
    </div>
  )
}
