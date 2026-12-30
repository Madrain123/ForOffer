import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  Ellipsis,
  Eye,
  FilePenLine,
  FileSearch,
  FolderOpen,
  History,
  FileUp,
  LayoutGrid,
  List,
  PenLine,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  filterDocs,
  relativeTime,
  templates,
  templateKeys,
  uniqueTitle,
  type Resume,
  type Template,
} from './model'
import { gallerySample } from './examples'
import { Thumbnail } from './Paper'
import { Materials } from './Materials'
import { Trash } from './Trash'
import type { SavedResume } from './api'
import { Brand, Modal, useDismiss } from './ui'
import { download } from './storage'
import './library.css'

const sample = gallerySample()
const previews = templateKeys.map((template) => ({
  ...sample,
  layout: { ...sample.layout, template, color: templates[template].color },
}))
const sorts = { recent: '最近编辑', old: '最早编辑', name: '名称排序' }

type Actions = {
  history: (doc: Resume) => void
  change: (doc: Resume) => void
  rename: (doc: Resume) => void
  remove: (doc: Resume) => void
  duplicate: (doc: Resume) => void
}
interface Props extends Actions {
  docs: Resume[]
  gallery: boolean
  materials: boolean
  trash: boolean
  recover: (entry: SavedResume) => void
  importPdf: (file: File) => void
  notify: (text: string) => void
  create: (title: string, tpl: Template) => void
  importFile: (f: File) => void
  error: boolean
}

function Card({ doc, actions, now }: { doc: Resume; actions: Actions; now: number }) {
  const [open, setOpen] = useState(false)
  const [above, setAbove] = useState(false)
  const ref = useDismiss(open, () => setOpen(false))
  const edit = '#/edit/' + doc.id
  const preview = '#/preview/' + doc.id
  const star = doc.starred ? '取消星标' : '添加星标'
  return (
    <article className={'resume-card' + (open ? ' raised' : '')}>
      <a href={edit} aria-label={'编辑 ' + doc.title} className={'cover ' + doc.layout.template}>
        <Thumbnail doc={doc} />
        <span className="edit-chip">
          <PenLine size={16} /> 编辑简历
        </span>
      </a>
      <button
        className={'favorite icon' + (doc.starred ? ' marked' : '')}
        aria-label={star + ' ' + doc.title}
        title={star}
        onClick={() => actions.change({ ...doc, starred: !doc.starred })}
      >
        <Star fill={doc.starred ? 'currentColor' : 'none'} />
      </button>
      <div className="card-foot">
        <div className="card-info">
          <a href={edit} title={doc.title}>
            {doc.title}
          </a>
          <div className="edited" title={new Date(doc.edited).toLocaleString('zh-CN')}>
            <Clock3 size={14} />
            {relativeTime(doc.edited, now)}编辑
            {doc.example && <span className="sample-label">示例</span>}
          </div>
        </div>
        <a
          className="icon quick-preview"
          href={preview}
          aria-label={'预览 ' + doc.title}
          title="预览与导出"
        >
          <Eye />
        </a>
        <div className="popup" ref={ref}>
          <button
            className="icon more"
            aria-expanded={open}
            aria-label={doc.title + ' 更多操作'}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              setAbove(window.innerHeight - box.bottom < 320 && box.top > window.innerHeight - box.bottom)
              setOpen(!open)
            }}
          >
            <Ellipsis />
          </button>
          {open && (
            <div className={'dropdown' + (above ? ' above' : '')} onClick={() => setOpen(false)}>
              <a href={edit}>
                <FilePenLine />
                编辑简历
              </a>
              <a href={preview}>
                <Eye />
                预览与导出
              </a>
              <button onClick={() => actions.history(doc)}>
                <History />
                版本历史
              </button>
              <button onClick={() => actions.rename(doc)}>
                <PenLine />
                重命名
              </button>
              <button onClick={() => actions.duplicate(doc)}>
                <Copy />
                复制简历
              </button>
              <button onClick={() => download(doc)}>
                <Download />
                下载备份
              </button>
              <hr />
              <button className="red" onClick={() => actions.remove(doc)}>
                <Trash2 />
                删除简历
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

function TemplatePreview({
  initial,
  useTemplate,
  close,
}: {
  initial: Template
  useTemplate: (template: Template) => void
  close: () => void
}) {
  const [index, setIndex] = useState(templateKeys.indexOf(initial))
  const template = templateKeys[index]
  const step = (by: number) => setIndex((i) => (i + by + templateKeys.length) % templateKeys.length)
  useEffect(() => {
    function navigate(e: KeyboardEvent) {
      if (e.key === 'ArrowLeft') step(-1)
      if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', navigate)
    return () => window.removeEventListener('keydown', navigate)
  }, [])
  return (
    <Modal title={templates[template].name} close={close} wide>
      <div className="sample-tools">
        <button className="icon" aria-label="上一款" onClick={() => step(-1)}>
          <ChevronLeft />
        </button>
        <span aria-live="polite">
          {index + 1} / {templateKeys.length}
        </span>
        <button className="icon" aria-label="下一款" onClick={() => step(1)}>
          <ChevronRight />
        </button>
        <button className="btn primary" onClick={() => useTemplate(template)}>
          使用模板
        </button>
      </div>
      <div className="sample-scroll">
        <Thumbnail doc={previews[index]} enlarged />
      </div>
    </Modal>
  )
}

function CreateForm({
  docs,
  initial,
  create,
  close,
}: Pick<Props, 'docs' | 'create'> & { initial: Template; close: () => void }) {
  const [title, setTitle] = useState(uniqueTitle(docs, '未命名简历'))
  const [tpl, setTpl] = useState(initial)
  return (
    <Modal title="新建简历" close={close} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim()) create(title.trim(), tpl)
        }}
      >
        <label className="field">
          简历名称
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            placeholder="例如，产品经理 · 社招版"
          />
        </label>
        <div className="field tpl-field">选择模板</div>
        <div className="choose-template">
          {templateKeys.map((key, i) => (
            <button
              key={key}
              type="button"
              className={tpl === key ? 'selected' : ''}
              aria-pressed={tpl === key}
              onClick={() => setTpl(key)}
            >
              <div>
                <Thumbnail doc={previews[i]} />
                {tpl === key && <Check />}
              </div>
              {templates[key].name}
            </button>
          ))}
        </div>
        <p className="muted small">新简历从空白内容开始，编辑时可随时更换模板。</p>
        <div className="actions">
          <button className="btn" type="button" onClick={close}>
            取消
          </button>
          <button className="btn primary" disabled={!title.trim()}>
            创建简历
          </button>
        </div>
      </form>
    </Modal>
  )
}

function Guide({ close }: { close: () => void }) {
  return (
    <Modal title="使用帮助" close={close}>
      <div className="guide">
        <h3>开始编辑</h3>
        <p>
          首次使用时有三份虚构示例，可以直接修改或删除。点击「新建简历」可从空白内容开始，也可以在简历的更多菜单里复制已有版本。
        </p>
        <h3>导入 PDF</h3>
        <p>
          首页点「导入
          PDF」，对照原件核对字段后创建简历。扫描件会在本机识别。可在「识别原文」中修正文字、分行和模块标题后重新解析。照片和原始版式不会自动导入。
        </p>
        <h3>版本历史与回收站</h3>
        <p>
          在编辑器或简历的更多菜单里打开「版本历史」，可保存带备注的版本、对比、恢复或另存为新简历。恢复前系统会自动备份。删除的简历和版本可在「回收站」中恢复，永久删除后无法找回。
        </p>
        <h3>添加和调整模块</h3>
        <p>
          点击加号启用模块，减号仅隐藏模块，重新添加会恢复内容。用上下箭头调整模块和条目的顺序。空白内容不会出现在简历上。
        </p>
        <h3>个人资料库</h3>
        <p>
          在「个人资料库」点击「从已有简历导入」，选择一份简历，勾选照片、基本信息和经历后确认导入。重复资料会自动跳过。编辑其他简历时，在对应模块选择「从资料库导入」。导入后两份内容独立保存。
        </p>
        <h3>预览和导出</h3>
        <p>
          在「预览与导出」中切换模板。开启「自动排成一页」后会随内容调整字号与间距，关闭即可恢复手动参数。
          点击「打印 / 保存 PDF」，选择「另存为 PDF」，纸张设为 A4，缩放设为
          100%。「导出json」会保存可再次导入的完整简历。
        </p>
        <h3>数据保存在什么地方？</h3>
        <p>
          简历自动保存到本机的 SQLite
          数据库。使用原来的浏览器和网址打开应用，就能自动迁移旧版简历，原始数据会保留。换电脑前可在更多菜单中下载
          JSON 备份，再通过「导入备份」恢复。
        </p>
      </div>
    </Modal>
  )
}

export function Library(props: Props) {
  const { docs, gallery, materials, trash, create, importFile, error } = props
  const [dialog, setDialog] = useState<Template | { preview: Template } | 'help' | null>(null)
  const [query, setQuery] = useState('')
  const [favorites, setFavorites] = useState(false)
  const [sort, setSort] = useState<keyof typeof sorts>('recent')
  const [sortOpen, setSortOpen] = useState(false)
  const [list, setList] = useState(false)
  const [now, setNow] = useState(Date.now())
  const input = useRef<HTMLInputElement>(null)
  const pdfInput = useRef<HTMLInputElement>(null)
  const sortRef = useDismiss(sortOpen, () => setSortOpen(false))
  const visible = filterDocs(docs, query, sort, favorites)
  function importBackup(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) {
      setQuery('')
      setFavorites(false)
      importFile(file)
    }
  }
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    setDialog(null)
  }, [gallery, materials, trash])
  return (
    <>
      <header className="topbar">
        <div className="container">
          <Brand />
          <nav>
            <a href="#/" className={!gallery && !materials && !trash ? 'current' : ''}>
              我的简历
            </a>
            <a href="#/templates" className={gallery ? 'current' : ''}>
              简历模板
            </a>
            <a href="#/materials" className={materials ? 'current' : ''}>
              个人资料库
            </a>
            <a href="#/trash" className={trash ? 'current' : ''}>
              回收站
            </a>
          </nav>
          <div className="nav-end">
            <span className="privacy" title="简历保存在本机 SQLite 数据库">
              <ShieldCheck size={17} />
              {error ? '本地存储异常' : '仅本地存储'}
            </span>
            <button className="help" onClick={() => setDialog('help')} aria-label="使用帮助">
              <CircleHelp size={18} />
              <span>使用帮助</span>
            </button>
          </div>
        </div>
      </header>
      <main className="container library">
        {trash ? (
          <Trash recover={props.recover} notify={props.notify} />
        ) : materials ? (
          <Materials notify={props.notify} />
        ) : gallery ? (
          <>
            <div className="gallery-title">
              <h1>简历模板</h1>
              <p>点击简历放大预览，左右切换对比排版。</p>
            </div>
            <div className="cards gallery">
              {templateKeys.map((tpl, i) => (
                <article key={tpl} className="resume-card">
                  <button
                    className={'cover ' + tpl}
                    aria-label={'放大预览' + templates[tpl].name}
                    onClick={() => setDialog({ preview: tpl })}
                  >
                    <Thumbnail doc={previews[i]} />
                    <span className="edit-chip">
                      <Eye size={16} /> 放大预览
                    </span>
                  </button>
                  <div className="card-foot">
                    <div className="card-info">
                      <h3>{templates[tpl].name}</h3>
                      <div className="edited">{templates[tpl].desc}</div>
                    </div>
                    <button className="use-tpl" onClick={() => setDialog(tpl)}>
                      使用模板
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <>
            <section className="hero">
              <img className="hero-art" src="/banner.svg" alt="" />
              <div className="hero-text">
                <h1>我的简历</h1>
                <p>
                  为不同岗位准备专属简历，<span>随时编辑、预览与导出。</span>
                </p>
                <div>
                  <button className="btn primary" onClick={() => setDialog('classic')}>
                    <Plus size={20} />
                    新建简历
                  </button>
                  <button className="btn" onClick={() => pdfInput.current?.click()}>
                    <FileUp />
                    导入 PDF
                  </button>
                  <button
                    className="btn"
                    onClick={() => input.current?.click()}
                    title="导入 ForOffer 的 JSON 备份文件"
                  >
                    <Upload size={17} />
                    导入备份
                  </button>
                  <input
                    type="file"
                    ref={input}
                    accept=".json,application/json"
                    hidden
                    onChange={importBackup}
                  />
                </div>
              </div>
            </section>
            <input
              type="file"
              aria-label="选择 PDF 简历"
              accept=".pdf,application/pdf"
              hidden
              ref={pdfInput}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) props.importPdf(file)
              }}
            />
            <div className="toolbar">
              <div className="filters">
                <button
                  className={!favorites ? 'active' : ''}
                  aria-pressed={!favorites}
                  onClick={() => setFavorites(false)}
                >
                  全部简历<span>{docs.length}</span>
                </button>
                <button
                  className={favorites ? 'active' : ''}
                  aria-pressed={favorites}
                  onClick={() => setFavorites(true)}
                >
                  <Star size={16} />
                  星标简历
                </button>
              </div>
              <div className="tools">
                <label className="search">
                  <Search size={17} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索简历"
                    aria-label="搜索简历"
                  />
                  {query && (
                    <button onClick={() => setQuery('')} aria-label="清除搜索">
                      <X size={15} />
                    </button>
                  )}
                </label>
                <div className="popup" ref={sortRef}>
                  <button className="sort" aria-expanded={sortOpen} onClick={() => setSortOpen(!sortOpen)}>
                    <ArrowDownWideNarrow size={17} />
                    {sorts[sort]}
                    <ChevronDown size={14} />
                  </button>
                  {sortOpen && (
                    <div className="dropdown">
                      {(Object.keys(sorts) as (keyof typeof sorts)[]).map((k) => (
                        <button
                          key={k}
                          onClick={() => {
                            setSort(k)
                            setSortOpen(false)
                          }}
                        >
                          {sorts[k]}
                          {sort === k && <Check />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="view-switch">
                  <button
                    className={!list ? 'active' : ''}
                    aria-pressed={!list}
                    aria-label="网格视图"
                    title="网格视图"
                    onClick={() => setList(false)}
                  >
                    <LayoutGrid />
                  </button>
                  <button
                    className={list ? 'active' : ''}
                    aria-pressed={list}
                    aria-label="列表视图"
                    title="列表视图"
                    onClick={() => setList(true)}
                  >
                    <List />
                  </button>
                </div>
              </div>
            </div>
            {visible.length ? (
              <div className={'cards' + (list ? ' list' : '')}>
                {visible.map((doc) => (
                  <Card key={doc.id} doc={doc} now={now} actions={props} />
                ))}
              </div>
            ) : (
              <div className="empty">
                {query ? <FileSearch /> : favorites ? <Star /> : <FolderOpen />}
                <h3>{query ? '没有找到相关简历' : favorites ? '还没有星标简历' : '还没有简历'}</h3>
                {query || favorites ? (
                  <button
                    onClick={() => {
                      setQuery('')
                      setFavorites(false)
                    }}
                  >
                    查看全部简历
                  </button>
                ) : (
                  <button onClick={() => setDialog('classic')}>创建第一份简历</button>
                )}
              </div>
            )}
          </>
        )}
      </main>
      {dialog === 'help' ? (
        <Guide close={() => setDialog(null)} />
      ) : dialog && typeof dialog === 'object' ? (
        <TemplatePreview initial={dialog.preview} useTemplate={setDialog} close={() => setDialog(null)} />
      ) : (
        dialog && <CreateForm docs={docs} initial={dialog} create={create} close={() => setDialog(null)} />
      )}
    </>
  )
}
