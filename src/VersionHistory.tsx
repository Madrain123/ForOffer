import { useEffect, useState } from 'react'
import { Copy, RotateCcw, Plus, GitCompareArrows, Eye, History } from 'lucide-react'
import { resumeApi, type SavedResume, type SaveQueue, type Snapshot, type Versions } from './api'
import { basicFields, fieldsOf, modules, templates, fontOptions, defaults, type Resume } from './model'
import { Modal } from './ui'
import { Paper } from './Paper'
import './history.css'

const names = { auto: '自动保存', manual: '手动保存', restore: '恢复前备份' }
const timestamp = (time: number) => new Date(time).toLocaleString('zh-CN', { hour12: false })
const label = (v: Snapshot) => v.note || names[v.kind]
const ignoreLayout = () => {}

function fields(doc: Resume) {
  const values = new Map<string, string>()
  const { layout: l } = doc
  values.set('简历名称', doc.title)
  for (const key of Object.keys(basicFields) as (keyof typeof basicFields)[])
    values.set(basicFields[key], doc.info[key])
  values.set('照片', doc.info.photo)
  values.set('模板', templates[l.template].name)
  values.set(
    '排版',
    [
      fontOptions[l.font],
      l.color,
      '字号 ' + l.size,
      '行距 ' + l.spacing,
      '段距 ' + l.gap,
      '页边距 ' + l.margin,
      '标题倍率 ' + (l.headingScale ?? defaults.headingScale),
      l.autoFit ? '自动排成一页' : '手动排版',
    ].join(' · '),
  )
  values.set(
    '模块顺序',
    doc.sections.map((s) => modules[s.kind].name + (s.visible ? '' : '（隐藏）')).join(' / '),
  )
  for (const s of doc.sections) {
    s.items.forEach((item, i) => {
      for (const [key, name] of Object.entries(fieldsOf(s.kind)))
        values.set(modules[s.kind].name + ' ' + (i + 1) + ' · ' + name, item.data[key] || '')
    })
  }
  return values
}

function Comparison({ left, right }: { left: Resume; right: Resume }) {
  const a = fields(left),
    b = fields(right)
  const changes = [...new Set([...a.keys(), ...b.keys()])].filter(
    (k) => (a.get(k) || '') !== (b.get(k) || ''),
  )
  if (!changes.length) return <div className="material-state">两份简历的内容和排版相同</div>
  return (
    <div className="version-diff">
      <div className="diff-head">
        <span>所选版本</span>
        <span>对照版本</span>
      </div>
      {changes.map((k) => (
        <section key={k}>
          <h4>{k}</h4>
          <div>
            {[a, b].map((map, i) => (
              <div key={i}>
                {k === '照片' && map.get(k) ? <img src={map.get(k)} alt="证件照" /> : map.get(k) || '—'}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

type Props = {
  doc: Resume
  queue: SaveQueue
  close: () => void
  restored: (entry: SavedResume) => void
  copy: (doc: Resume) => void
}
export function VersionHistory({ doc, queue, close, restored, copy }: Props) {
  const [history, setHistory] = useState<Versions>()
  const [selected, setSelected] = useState(0)
  const [target, setTarget] = useState(0)
  const [comparing, setComparing] = useState(false)
  const [cache, setCache] = useState<Record<number, Resume>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [note, setNote] = useState('')
  const versions = history?.items ?? []
  const chosen = versions.find((v) => v.id === selected)
  const current = selected === 0 ? doc : cache[selected]
  const other = target === 0 ? doc : cache[target]
  useEffect(() => {
    let ignore = false
    async function load() {
      const revision = await queue.ready(doc.id)
      const result = await resumeApi.versions(doc.id)
      if (result.revision !== revision) throw Error('这份简历已在其他页面更新，请刷新后再试。')
      if (!ignore) {
        setHistory(result)
        setSelected(result.items[0]?.id ?? 0)
      }
    }
    load().catch((err) => {
      if (!ignore) setError(err.message)
    })
    return () => {
      ignore = true
    }
  }, [doc.id, queue])
  useEffect(() => {
    let ignore = false
    const ids = [selected, comparing ? target : 0].filter((id) => id && !cache[id])
    if (ids.length)
      Promise.all(ids.map(async (id) => [id, await resumeApi.version(doc.id, id)] as const))
        .then((rows) => {
          if (!ignore) setCache((prev) => ({ ...prev, ...Object.fromEntries(rows) }))
        })
        .catch((err) => {
          if (!ignore) setError(err.message)
        })
    return () => {
      ignore = true
    }
  }, [doc.id, selected, target, comparing, cache])
  function choose(id: number) {
    setSelected(id)
    if (id === target) setTarget(selected)
    setError('')
  }
  async function save(restore: boolean) {
    if (!history || busy) return
    setBusy(true)
    setError('')
    try {
      if (restore) restored(await resumeApi.restoreVersion(doc.id, history.revision, selected))
      else {
        const result = await resumeApi.createVersion(doc.id, history.revision, note)
        setHistory(result)
        setSelected(result.items[0].id)
        setTarget(0)
        setComparing(false)
        setCreating(false)
        setNote('')
      }
    } catch (err) {
      setError((err as Error).message)
      setCreating(false)
      setConfirm(false)
    } finally {
      setBusy(false)
    }
  }
  const options = [
    <option key={0} value={0} disabled={!selected}>
      当前简历
    </option>,
    ...versions.map((v) => (
      <option key={v.id} value={v.id} disabled={v.id === selected}>
        {label(v)} · {timestamp(v.created)}
      </option>
    )),
  ]
  return (
    <Modal
      title="版本历史"
      wide
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="version-manager">
        <aside>
          <button className="btn primary" disabled={!history || busy} onClick={() => setCreating(true)}>
            <Plus />
            保存当前版本
          </button>
          <p>自动保留最近 30 个版本。手动保存和恢复前备份会一直保留。</p>
          <select aria-label="选择版本" value={selected} onChange={(e) => choose(Number(e.target.value))}>
            {options}
          </select>
          <div className="version-list">
            <button aria-pressed={!selected} onClick={() => choose(0)}>
              <strong>当前简历</strong>
              <small>{doc.title}</small>
            </button>
            {versions.map((v) => (
              <button key={v.id} aria-pressed={v.id === selected} onClick={() => choose(v.id)}>
                <strong>{label(v)}</strong>
                <small>{timestamp(v.created)}</small>
              </button>
            ))}
            {history && !versions.length && <p>还没有历史版本。修改简历时会自动记录，也可以手动保存。</p>}
          </div>
        </aside>
        <div className="version-main">
          <div className="version-tools">
            <button aria-pressed={!comparing} onClick={() => setComparing(false)}>
              <Eye size={16} />
              预览
            </button>
            <button
              aria-pressed={comparing}
              disabled={!versions.length}
              onClick={() => {
                if (target === selected) setTarget(selected ? 0 : versions[0].id)
                setComparing(true)
              }}
            >
              <GitCompareArrows size={16} />
              对比
            </button>
            {comparing ? (
              <select
                aria-label="对照版本"
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
              >
                {options}
              </select>
            ) : (
              <span>{chosen ? names[chosen.kind] + ' · ' + timestamp(chosen.created) : '当前简历'}</span>
            )}
          </div>
          <div className="version-scroll" key={selected + '-' + target + '-' + comparing}>
            {!current || (comparing && !other) ? (
              <p className="material-state">{!error && '正在读取版本…'}</p>
            ) : comparing ? (
              <Comparison left={current} right={other} />
            ) : (
              <Paper doc={current} zoom={1} onLayout={ignoreLayout} />
            )}
          </div>
          {error && (
            <p className="material-error" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button className="btn" disabled={!current || busy} onClick={() => copy(current)}>
              <Copy />
              另存为新简历
            </button>
            <button
              className="btn primary"
              disabled={!chosen || !current || busy}
              onClick={() => setConfirm(true)}
            >
              <RotateCcw />
              恢复此版本
            </button>
          </div>
        </div>
      </div>
      {creating && (
        <Modal
          title="保存当前版本"
          close={() => {
            if (!busy) setCreating(false)
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void save(false)
            }}
          >
            <label className="field">
              版本备注
              <input
                type="text"
                maxLength={120}
                value={note}
                placeholder="选填，例如：春招定稿"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <div className="actions">
              <button type="button" className="btn" disabled={busy} onClick={() => setCreating(false)}>
                取消
              </button>
              <button className="btn primary" disabled={busy}>
                保存版本
              </button>
            </div>
          </form>
        </Modal>
      )}
      {confirm && chosen && (
        <Modal
          title="恢复这个版本？"
          close={() => {
            if (!busy) setConfirm(false)
          }}
        >
          <p className="confirm-text">
            将恢复「{label(chosen)}」的内容和排版。系统会先备份当前简历，你可以随时在版本历史中找回。
          </p>
          <div className="actions">
            <button className="btn" disabled={busy} onClick={() => setConfirm(false)}>
              取消
            </button>
            <button className="btn primary" disabled={busy} onClick={() => save(true)}>
              <History />
              确认恢复
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  )
}
