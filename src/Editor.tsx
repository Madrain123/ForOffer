import { useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  FileJson,
  History,
  Eye,
  ListOrdered,
  Maximize,
  Minus,
  Palette,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  Settings2,
  UserRound,
  WandSparkles,
} from 'lucide-react'
import {
  defaults,
  fontOptions,
  hasContent,
  kinds,
  modules,
  move,
  presets,
  templateKeys,
  templates,
  toggleSection,
  type Kind,
  type Layout,
  type Resume,
} from './model'
import { download } from './storage'
import { SaveState } from './ui'
import type { SaveStatus } from './api'
import { Paper, type PageReport } from './Paper'
import { Arrows, BasicInputs, PhotoControl, SectionFields, StoreButton } from './Fields'
import { moduleIcons as icons } from './moduleIcons'
import { basicData, newMaterial, type Material, type MaterialKind } from './material'
import { MaterialForm, MaterialPicker } from './Materials'
import './editor.css'

type Active = 'basic' | Kind
const colors = {
  蓝色: '#3157a1',
  绿色: '#0c897e',
  棕色: '#a36236',
  深灰色: '#323a49',
  紫色: '#6740bf',
  红色: '#a63756',
  青蓝色: '#136b85',
  靛紫色: '#59439c',
}
const sliders = [
  ['size', '正文字号', 12, 19, 0.5, 'px'],
  ['spacing', '行距', 1.2, 2.2, 0.05, ' 倍'],
  ['gap', '模块间距', 8, 40, 1, 'px'],
  ['margin', '页边距', 24, 80, 2, 'px'],
] as const

function Typesetting({
  layout,
  change,
  report,
  empty,
}: {
  layout: Layout
  change: (l: Layout) => void
  report: PageReport
  empty: boolean
}) {
  const set = (patch: Partial<Layout>) => change({ ...layout, ...patch })
  const selected = layout.template
  const automatic = !!layout.autoFit
  const overflow = automatic && report.pages > 1
  const metrics = report.metrics
  const headingScale = layout.headingScale ?? defaults.headingScale
  return (
    <aside className="layout-panel">
      <div className="panel-title">
        <Settings2 size={19} />
        <h2>简历排版</h2>
        <button className="reset" onClick={() => set({ ...defaults, color: templates[selected].color })}>
          <RotateCcw size={14} />
          重置
        </button>
      </div>
      <div className={'auto-layout' + (automatic ? ' on' : '') + (overflow ? ' over' : '')}>
        <button
          type="button"
          role="switch"
          aria-checked={automatic}
          aria-describedby="layout-hint"
          onClick={() => set({ autoFit: !automatic })}
        >
          <WandSparkles size={17} />
          自动排成一页
          <span className="switch-track" />
        </button>
        <p id="layout-hint" aria-live="polite">
          {overflow
            ? '内容过长，最小字号 12px 仍放不下。已保留原排版，共 ' + report.pages + ' 页。'
            : !automatic
              ? '根据内容自动调整字号、行距和留白。'
              : empty
                ? '填写内容后将自动适配 A4 纸张。'
                : '已排为 1 页，关闭可恢复手动参数。'}
        </p>
      </div>
      <h4>简历模板</h4>
      <div className="tpl-options">
        {templateKeys.map((key) => (
          <button
            className={selected === key ? 'selected' : ''}
            key={key}
            aria-pressed={selected === key}
            title={templates[key].desc}
            onClick={() => set({ template: key, color: templates[key].color })}
          >
            <span className={'mini ' + key} style={{ color: templates[key].color }}>
              <b />
              <i />
              <i />
              <b />
              <i />
              <i />
              <i />
              <b />
              <i />
              {selected === key && <Check />}
            </span>
            {templates[key].name}
          </button>
        ))}
      </div>
      {selected === 'banner' && (
        <p className="column-note">
          教育、技能和获奖放在左栏，其他经历放在右栏。只填一栏时自动使用整页宽度。
        </p>
      )}
      <h4>主题颜色</h4>
      <div className="palette">
        {Object.entries(colors).map(([label, color]) => (
          <button
            key={color}
            aria-label={label}
            aria-pressed={layout.color === color}
            style={{ background: color }}
            onClick={() => set({ color })}
          >
            {color === layout.color && <Check />}
          </button>
        ))}
        <label
          title="自定义颜色"
          style={
            Object.values(colors).includes(layout.color)
              ? undefined
              : { background: layout.color, color: 'white' }
          }
        >
          <Palette size={17} />
          <input
            aria-label="自定义颜色"
            type="color"
            value={layout.color}
            onChange={(e) => set({ color: e.target.value })}
          />
        </label>
      </div>
      <label className="field font-select">
        正文字体
        <select
          aria-label="正文字体"
          value={layout.font}
          onChange={(e) => set({ font: e.target.value as Layout['font'] })}
        >
          {Object.entries(fontOptions).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="slider">
        <span>
          模块标题大小<output>{Math.round(headingScale * 100)}%</output>
        </span>
        <input
          type="range"
          aria-label="模块标题大小"
          min={105}
          max={160}
          step={1}
          value={Math.round(headingScale * 100)}
          onChange={(e) => set({ headingScale: +e.target.value / 100 })}
        />
      </label>
      {automatic ? (
        <div className="metric-summary">
          <h4>{overflow ? '当前排版' : '自动排版参数'}</h4>
          <dl>
            {sliders.map(([key, label, , , , unit]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{metrics[key] + unit}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <>
          <div className="density" role="group" aria-label="排版预设">
            {Object.entries(presets).map(([name, values]) => (
              <button
                key={name}
                type="button"
                aria-pressed={sliders.every(([key]) => layout[key] === values[key])}
                onClick={() => set(values)}
              >
                {name}
              </button>
            ))}
          </div>
          {sliders.map(([key, label, min, max, step, unit]) => (
            <label key={key} className="slider">
              <span>
                {label}
                <output>{layout[key] + unit}</output>
              </span>
              <input
                type="range"
                aria-label={label}
                min={min}
                max={max}
                step={step}
                value={layout[key]}
                onChange={(e) => set({ [key]: +e.target.value })}
              />
            </label>
          ))}
        </>
      )}
      <p className="print-tip">在打印窗口选择「另存为 PDF」，使用 A4 纸张和 100% 缩放。</p>
    </aside>
  )
}

interface Props {
  doc: Resume
  preview: boolean
  status: SaveStatus
  update: (d: Resume) => void
  rename: () => void
  history: () => void
  notify: (s: string) => void
}

export function Editor({ doc, preview, status, update, rename, notify, history }: Props) {
  const [active, setActive] = useState<Active>('basic')
  const [picker, setPicker] = useState<MaterialKind | null>(null)
  const [draft, setDraft] = useState<Material | null>(null)
  const basic = basicData(doc.info)
  const [report, setReport] = useState<PageReport>({ pages: 1, metrics: doc.layout })
  const [zoom, zoomTo] = useState(1)
  const [drawer, setDrawer] = useState(false)
  const [layoutOpen, setLayoutOpen] = useState(false)
  const form = useRef<HTMLDivElement>(null)
  const enabled = doc.sections.filter((s) => s.visible)
  const order = [...enabled.map((s) => s.kind), ...kinds.filter((k) => !enabled.some((s) => s.kind === k))]
  const current = enabled.find((s) => s.kind === active)
  const pos = current ? enabled.indexOf(current) : -1
  const previewHref = '#/preview/' + doc.id
  function choose(kind: Active) {
    if (kind !== 'basic' && !enabled.some((s) => s.kind === kind))
      update({ ...doc, sections: toggleSection(doc.sections, kind) })
    setActive(kind)
    setDrawer(false)
    if (form.current) form.current.scrollTop = 0
  }
  function toggle(kind: Kind) {
    if (!enabled.some((s) => s.kind === kind)) {
      choose(kind)
      return
    }
    update({ ...doc, sections: toggleSection(doc.sections, kind) })
    if (kind === active) choose('basic')
    notify('已隐藏' + modules[kind].name + '，重新添加可恢复')
  }
  function reorder(to: number) {
    const hidden = doc.sections.filter((s) => !s.visible)
    update({ ...doc, sections: [...move(enabled, pos, to), ...hidden] })
  }
  function resetView() {
    setDrawer(false)
    setLayoutOpen(false)
    zoomTo(1)
  }
  const exportBtn = (
    <a href={previewHref} className="btn primary" onClick={resetView}>
      <Eye />
      预览与导出
    </a>
  )
  return (
    <div
      className={'workspace' + (preview ? ' exporting' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setDrawer(false)
          setLayoutOpen(false)
        }
      }}
    >
      <header className="editor-header">
        <a
          href={preview ? '#/edit/' + doc.id : '#/'}
          className="back-link"
          aria-label={preview ? '返回编辑' : '我的简历'}
          onClick={resetView}
        >
          <ArrowLeft size={19} />
          <span>{preview ? '返回编辑' : '我的简历'}</span>
        </a>
        <button className="doc-title" onClick={rename} title="重命名简历">
          <strong>{doc.title}</strong>
          <PenLine size={15} />
        </button>
        <SaveState status={status} />
        <div className="editor-actions">
          <button
            className="backup history-button"
            title="版本历史"
            aria-label="版本历史"
            onClick={history}
          >
            <History size={18} />
            <span>版本历史</span>
          </button>
          <button className="backup" title="导出json" aria-label="导出json" onClick={() => download(doc)}>
            <FileJson size={17} />
            <span>导出json</span>
          </button>
          {preview ? (
            <button className="btn primary" disabled={!hasContent(doc)} onClick={() => window.print()}>
              <Printer />
              打印 / 保存 PDF
            </button>
          ) : (
            exportBtn
          )}
        </div>
      </header>
      <div className="editor-body">
        {(drawer || layoutOpen) && (
          <button className="mobile-only underlay" aria-label="收起侧栏" onClick={resetView} />
        )}
        {preview ? (
          <div className={'layout-wrap' + (layoutOpen ? ' open' : '')}>
            <Typesetting
              layout={doc.layout}
              report={report}
              empty={!hasContent(doc)}
              change={(layout) => update({ ...doc, layout })}
            />
          </div>
        ) : (
          <>
            <aside className={'module-panel' + (drawer ? ' open' : '')}>
              <div className="panel-caption">
                模块
                <button className="mobile-only icon" onClick={() => setDrawer(false)} aria-label="收起模块">
                  <ChevronLeft />
                </button>
              </div>
              <button
                className={'module basic' + (active === 'basic' ? ' selected' : '')}
                onClick={() => choose('basic')}
              >
                <UserRound />
                基本信息
              </button>
              {order.map((kind) => {
                const { name } = modules[kind]
                const Icon = icons[kind]
                const s = enabled.find((sec) => sec.kind === kind)
                const action = (s ? '隐藏' : '添加') + name
                return (
                  <div
                    className={
                      'module ' + kind + (active === kind ? ' selected' : '') + (s ? ' enabled' : '')
                    }
                    key={kind}
                  >
                    <button className="module-name" onClick={() => choose(kind)}>
                      <Icon />
                      {name}
                      {s && kind !== 'skills' && kind !== 'summary' && <span>{s.items.length}</span>}
                    </button>
                    <button
                      className="toggle-module"
                      aria-label={action + '模块'}
                      title={action}
                      onClick={() => toggle(kind)}
                    >
                      {s ? <Minus /> : <Plus />}
                    </button>
                  </div>
                )
              })}
              <hr />
              <div className="panel-caption">导出</div>
              <a href={previewHref} className="module export-link" onClick={resetView}>
                <Printer />
                预览与导出
              </a>
            </aside>
            <div className="form-pane" ref={form}>
              <div className="form-content">
                <button className="mobile-only btn show-modules" onClick={() => setDrawer(true)}>
                  <ListOrdered />
                  选择 / 添加模块
                </button>
                <div className="field-heading">
                  <h2>{current ? modules[current.kind].name : '基本信息'}</h2>
                  <button className="import-material" onClick={() => setPicker(current?.kind ?? 'basic')}>
                    <BookOpen size={16} />
                    从资料库导入
                  </button>
                  {current && (
                    <div className="reorder">
                      <Arrows name="模块" index={pos} total={enabled.length} shift={reorder} />
                    </div>
                  )}
                </div>
                <p className="hint">
                  {current ? '空白字段不会显示在简历上。' : '填写个人资料和联系方式，所有字段均为选填。'}
                </p>
                {current ? (
                  <SectionFields
                    key={current.kind}
                    section={current}
                    store={(data) => setDraft(newMaterial(current.kind, data))}
                    change={(s) =>
                      update({ ...doc, sections: doc.sections.map((sec) => (sec === current ? s : sec)) })
                    }
                  />
                ) : (
                  <>
                    <PhotoControl
                      photo={doc.info.photo}
                      notify={notify}
                      change={(photo) => update({ ...doc, info: { ...doc.info, photo } })}
                    >
                      <div className="photo-library-actions">
                        <button onClick={() => setPicker('photo')}>从资料库选照片</button>
                        {doc.info.photo && (
                          <StoreButton
                            label="存入资料库"
                            onClick={() => setDraft(newMaterial('photo', { photo: doc.info.photo }))}
                          />
                        )}
                      </div>
                    </PhotoControl>
                    <BasicInputs
                      data={basic}
                      change={(data) => update({ ...doc, info: { ...doc.info, ...data } })}
                    />
                    {Object.values(basic).some((v) => v.trim()) && (
                      <StoreButton
                        label="将基本信息存入资料库"
                        onClick={() => setDraft(newMaterial('basic', basic))}
                      />
                    )}
                  </>
                )}
                {picker && (
                  <MaterialPicker
                    kind={picker}
                    doc={doc}
                    close={() => setPicker(null)}
                    apply={({ doc: updated, count, firstId }) => {
                      update(updated)
                      setPicker(null)
                      notify('已导入 ' + count + ' 条资料')
                      if (firstId)
                        requestAnimationFrame(() =>
                          document.getElementById('row-' + firstId)?.scrollIntoView({ block: 'nearest' }),
                        )
                    }}
                  />
                )}
                {draft && (
                  <MaterialForm
                    initial={draft}
                    fromResume
                    close={() => setDraft(null)}
                    saved={() => {
                      setDraft(null)
                      notify('已存入个人资料库')
                    }}
                  />
                )}
              </div>
            </div>
          </>
        )}
        <section className="preview-pane">
          <div className="preview-tools">
            {preview ? (
              <>
                <strong className="desktop-only">预览与导出</strong>
                <button className="layout-btn mobile-only" onClick={() => setLayoutOpen(true)}>
                  <Settings2 size={17} />
                  排版设置
                </button>
              </>
            ) : (
              <strong>实时预览</strong>
            )}
            <span>A4 · {report.pages} 页</span>
            <div className="zoom">
              <button
                className="icon"
                title="缩小"
                aria-label="缩小"
                disabled={zoom <= 0.6}
                onClick={() => zoomTo(+(zoom - 0.1).toFixed(1))}
              >
                <Minus />
              </button>
              <button className="zoom-level" onClick={() => zoomTo(1)} title="重置缩放">
                {Math.round(zoom * 100)}%
              </button>
              <button
                className="icon"
                title="放大"
                aria-label="放大"
                disabled={zoom >= 2}
                onClick={() => zoomTo(+(zoom + 0.1).toFixed(1))}
              >
                <Plus />
              </button>
              <button
                className="icon"
                title="适应页面宽度"
                aria-label="适应页面宽度"
                onClick={() => zoomTo(1)}
              >
                <Maximize />
              </button>
            </div>
            {!preview && (
              <a href={previewHref} className="layout-btn" onClick={resetView}>
                <Settings2 size={16} />
                排版
              </a>
            )}
          </div>
          <div className="paper-scroll">
            <Paper doc={doc} zoom={zoom} onLayout={setReport} />
          </div>
        </section>
      </div>
    </div>
  )
}
