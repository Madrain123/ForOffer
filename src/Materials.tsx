import { useEffect, useState } from 'react'
import { Check, FileInput, FolderOpen, Layers3, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { materialsApi } from './api'
import { BasicInputs, EntryInputs, PhotoControl } from './Fields'
import {
  alreadyIncluded,
  importMaterials,
  isTextOnly,
  kindName,
  materialKinds,
  materialName,
  newMaterial,
  validMaterial,
  type Material,
  type MaterialKind,
  type SavedMaterial,
} from './material'
import { moduleIcons } from './moduleIcons'
import { basicFields, relativeTime, type Resume } from './model'
import { MaterialSummary } from './MaterialSummary'
import { ResumeImport } from './ResumeImport'
import { Confirmation, Modal } from './ui'
import './materials.css'

function useMaterials(kind?: MaterialKind) {
  const [items, setItems] = useState<SavedMaterial[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    materialsApi
      .list(kind)
      .then((result) => {
        if (!cancelled) setItems(result)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [kind, version])
  function saved(item: SavedMaterial) {
    setItems((prev) => [item, ...prev.filter((m) => m.id !== item.id)])
  }
  const status = loading ? (
    <p className="material-state" role="status">
      正在读取资料…
    </p>
  ) : error ? (
    <p className="material-state" role="alert">
      {error}{' '}
      <button className="btn" onClick={() => refresh((v) => v + 1)}>
        重新加载
      </button>
    </p>
  ) : null
  return { items, setItems, saved, status, setError, reload: () => refresh((v) => v + 1) }
}

type EditorProps = {
  initial: Material
  revision?: number
  fromResume?: boolean
  saved: (item: SavedMaterial) => void
  close: () => void
}

export function MaterialForm({ initial, revision, fromResume, saved, close }: EditorProps) {
  const [draft, setDraft] = useState<Material>(initial)
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const { kind, title, data, id } = draft
  const saveEnabled = validMaterial(draft) && !busy && !reading
  const change = (data: Material['data']) => setDraft({ ...draft, data })
  async function save() {
    if (!saveEnabled) return
    setError('')
    setBusy(true)
    try {
      saved(await materialsApi.save({ kind, data, id, title: title.trim() }, revision))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }
  const name = kindName(kind)
  const heading = fromResume ? '存入资料库 · ' + name : (revision ? '编辑' : '添加') + name
  return (
    <Modal
      title={heading}
      wide={kind !== 'photo'}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="material-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        {kind === 'photo' && (
          <PhotoControl
            photo={data.photo || ''}
            notify={setError}
            reading={setReading}
            change={(photo, filename) => {
              setError('')
              setDraft({ ...draft, title: title || filename?.slice(0, 80) || '', data: { photo } })
            }}
          >
            <p>按简历尺寸保存，长边最多 480 像素。</p>
          </PhotoControl>
        )}
        <label className="field material-title">
          资料名称（选填）
          <input
            maxLength={80}
            type="text"
            value={title}
            placeholder="用于查找，不会显示在简历上"
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        {kind === 'basic' ? (
          <BasicInputs data={data} change={change} />
        ) : (
          kind !== 'photo' && <EntryInputs kind={kind} data={data} change={change} />
        )}
        {error && (
          <p className="material-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn" disabled={busy} onClick={close}>
            取消
          </button>
          <button className="btn primary" disabled={!saveEnabled}>
            {busy ? '保存中…' : '保存资料'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function matches(item: Material, query: string) {
  const term = query.trim().toLowerCase()
  return (
    !term ||
    [item.title, kindName(item.kind), ...(item.kind === 'photo' ? [] : Object.values(item.data))].some(
      (v) => v.toLowerCase().includes(term),
    )
  )
}

function MaterialSearch({ query, change }: { query: string; change: (q: string) => void }) {
  return (
    <div className="search material-search">
      <Search size={16} />
      <input
        type="search"
        aria-label="搜索资料"
        value={query}
        placeholder="搜索资料名称或内容"
        onChange={(e) => change(e.target.value)}
      />
      {query && (
        <button aria-label="清空搜索" onClick={() => change('')}>
          <X size={15} />
        </button>
      )}
    </div>
  )
}

type Filter = MaterialKind | 'all'
const filters: Filter[] = ['all', ...materialKinds]
const filterName = (key: Filter) => (key === 'all' ? '全部资料' : kindName(key))

export function Materials({ notify }: { notify: (text: string) => void }) {
  const { items, setItems, status, saved, setError, reload } = useMaterials()
  const [importing, setImporting] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<Material | SavedMaterial | null>(null)
  const [deleting, setDeleting] = useState<SavedMaterial | null>(null)
  const shown = items.filter((item) => (filter === 'all' || filter === item.kind) && matches(item, query))
  const count = (key: Filter) => (key === 'all' ? items.length : items.filter((m) => m.kind === key).length)
  function select(key: Filter) {
    setFilter(key)
    setQuery('')
  }
  function create(kind: MaterialKind) {
    setPicking(false)
    setEditing(newMaterial(kind))
  }
  async function remove(item: SavedMaterial) {
    setDeleting(null)
    try {
      await materialsApi.remove(item)
      setItems((prev) => prev.filter((m) => m.id !== item.id))
      notify('已删除资料，已导入的简历不受影响')
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <section className="materials">
      <div className="materials-heading">
        <h1>个人资料库</h1>
        <div className="material-heading-actions">
          <button className="btn" disabled={!!status} onClick={() => setImporting(true)}>
            <FileInput />
            从已有简历导入
          </button>
          <button
            className="btn primary"
            disabled={!!status}
            onClick={() => (filter === 'all' ? setPicking(true) : create(filter))}
          >
            <Plus />
            添加资料
          </button>
        </div>
        <p>在这里整理照片和经历，编辑简历时按模块导入。</p>
      </div>
      <div className="materials-layout">
        <nav className="material-filters" aria-label="资料分类">
          {filters.map((key) => {
            const Icon = key === 'all' ? Layers3 : moduleIcons[key]
            return (
              <button key={key} aria-pressed={filter === key} onClick={() => select(key)}>
                <Icon size={17} />
                {filterName(key)}
                <span>{count(key)}</span>
              </button>
            )
          })}
        </nav>
        <div className="material-panel">
          <div className="material-tools">
            <h2>{filterName(filter)}</h2>
            <select aria-label="资料分类" value={filter} onChange={(e) => select(e.target.value as Filter)}>
              {filters.map((key) => (
                <option key={key} value={key}>
                  {filterName(key)} ({count(key)})
                </option>
              ))}
            </select>
            <MaterialSearch query={query} change={setQuery} />
          </div>
          {status ||
            (shown.length === 0 ? (
              <div className="material-empty">
                <div>
                  <FolderOpen size={38} strokeWidth={1.55} />
                </div>
                <h3>
                  {query
                    ? '没有找到相关资料'
                    : filter === 'all'
                      ? '先存一份常用资料'
                      : '还没有' + kindName(filter)}
                </h3>
                <p>
                  {query
                    ? '试试其他关键词，或清空搜索。'
                    : '已有简历？点击「从已有简历导入」一次保存多条资料。'}
                </p>
                <div className="material-shortcuts">
                  {query ? (
                    <button className="btn" onClick={() => setQuery('')}>
                      清空搜索
                    </button>
                  ) : (
                    (filter === 'all' ? (['photo', 'project', 'intern'] as const) : [filter]).map((key) => {
                      const Icon = moduleIcons[key]
                      return (
                        <button key={key} className="btn" onClick={() => create(key)}>
                          <Icon />
                          {key === 'photo' ? '上传照片' : '添加' + kindName(key)}
                        </button>
                      )
                    })
                  )}
                </div>
              </div>
            ) : (
              <ul className="material-list">
                {shown.map((item) => {
                  const name = materialName(item)
                  return (
                    <li key={item.id}>
                      <button
                        className="material-open"
                        aria-label={'查看' + name}
                        onClick={() => setEditing(item)}
                      >
                        <MaterialSummary item={item} />
                      </button>
                      <div className="material-meta">
                        <span>{kindName(item.kind)}</span>
                        <small>{relativeTime(item.edited, Date.now())}</small>
                      </div>
                      <button
                        className="icon"
                        aria-label={'编辑资料 ' + name}
                        title="编辑资料"
                        onClick={() => setEditing(item)}
                      >
                        <Pencil />
                      </button>
                      <button
                        className="icon delete-item"
                        aria-label={'删除资料 ' + name}
                        title="删除资料"
                        onClick={() => setDeleting(item)}
                      >
                        <Trash2 />
                      </button>
                    </li>
                  )
                })}
              </ul>
            ))}
        </div>
      </div>
      {importing && (
        <ResumeImport
          close={() => setImporting(false)}
          done={({ imported, skipped }) => {
            setImporting(false)
            select('all')
            reload()
            notify('已导入 ' + imported + ' 条资料' + (skipped ? '，跳过 ' + skipped + ' 条重复资料' : ''))
          }}
        />
      )}
      {picking && (
        <Modal title="选择资料类型" close={() => setPicking(false)}>
          <div className="kind-picker">
            {materialKinds.map((kind) => {
              const Icon = moduleIcons[kind]
              return (
                <button key={kind} onClick={() => create(kind)}>
                  <Icon size={19} />
                  {kindName(kind)}
                </button>
              )
            })}
          </div>
        </Modal>
      )}
      {editing && (
        <MaterialForm
          initial={editing}
          revision={'revision' in editing ? editing.revision : undefined}
          close={() => setEditing(null)}
          saved={(item) => {
            saved(item)
            setQuery('')
            setEditing(null)
            notify('资料已保存')
          }}
        />
      )}
      {deleting && (
        <Confirmation
          title="删除这条资料？"
          note={'将永久删除「' + materialName(deleting) + '」。已经导入简历的内容会保留。'}
          confirm={() => remove(deleting)}
          close={() => setDeleting(null)}
        />
      )}
    </section>
  )
}

type PickerProps = {
  doc: Resume
  kind: MaterialKind
  close: () => void
  apply: (result: ReturnType<typeof importMaterials>) => void
}

export function MaterialPicker({ doc, kind, close, apply }: PickerProps) {
  const { items, status, saved } = useMaterials(kind)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<SavedMaterial[]>([])
  const [creating, setCreating] = useState(false)
  const [replace, setReplace] = useState(false)
  const single = kind === 'photo' || kind === 'basic'
  const name = kindName(kind)
  const shown = items.filter((m) => matches(m, query))
  const conflicts =
    kind === 'basic' && selected.length
      ? (Object.keys(basicFields) as (keyof typeof basicFields)[])
          .filter((key) => {
            const incoming = selected[0].data[key]
            return incoming?.trim() && doc.info[key].trim() && doc.info[key] !== incoming
          })
          .map((key) => basicFields[key])
      : []
  const result = importMaterials(doc, kind, selected, replace)
  function toggle(item: SavedMaterial) {
    setReplace(false)
    setSelected((prev) =>
      prev.includes(item) ? prev.filter((m) => m !== item) : single ? [item] : [...prev, item],
    )
  }
  if (creating)
    return (
      <MaterialForm
        initial={newMaterial(kind)}
        close={() => setCreating(false)}
        saved={(item) => {
          saved(item)
          setCreating(false)
          setQuery('')
          if (!alreadyIncluded(doc, item)) toggle(item)
        }}
      />
    )
  return (
    <Modal title={'从资料库导入 · ' + name} wide close={close}>
      <div className="material-picker">
        <div className="material-tools">
          <MaterialSearch query={query} change={setQuery} />
          <button className="btn" onClick={() => setCreating(true)} disabled={!!status}>
            <Plus />
            添加资料
          </button>
        </div>
        <p className="picker-tip">
          {kind === 'photo'
            ? doc.info.photo
              ? '导入后将替换当前简历照片。'
              : '请选择一张照片。'
            : kind === 'basic'
              ? '默认只补充空白字段，照片单独导入。'
              : isTextOnly(kind)
                ? '可多选，按选择顺序追加到现有文字之后。'
                : '可多选，按选择顺序导入，保留已有经历。'}
        </p>
        <div className="picker-list">
          {status ||
            (shown.length === 0 ? (
              <p className="material-state">
                {query ? '没有找到相关资料' : '还没有' + name + '，可先添加资料。'}
              </p>
            ) : (
              shown.map((item) => {
                const included = alreadyIncluded(doc, item)
                const active = selected.includes(item)
                return (
                  <button
                    key={item.id}
                    className="material-option"
                    disabled={included}
                    aria-pressed={active}
                    onClick={() => toggle(item)}
                  >
                    <MaterialSummary item={item} full />
                    {included ? (
                      <small>已在简历中</small>
                    ) : (
                      <span className={'material-check' + (single ? ' single' : '')}>
                        {active && (single ? <Check size={14} /> : selected.indexOf(item) + 1)}
                      </span>
                    )}
                  </button>
                )
              })
            ))}
        </div>
        {!!conflicts.length && (
          <label className="material-replace">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            同时覆盖已填写的{conflicts.join('、')}
          </label>
        )}
        <div className="actions">
          <button className="btn" onClick={close}>
            取消
          </button>
          <button className="btn primary" disabled={!result.count} onClick={() => apply(result)}>
            {kind === 'photo' && doc.info.photo ? '替换照片' : '确认导入'}
            {!single && result.count > 0 && '（' + result.count + '）'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
