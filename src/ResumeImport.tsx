import { useEffect, useMemo, useState } from 'react'
import { materialsApi } from './api'
import {
  checkDuplicates,
  kindName,
  materialName,
  resumeMaterials,
  type BatchResult,
  type MaterialKind,
  type SavedMaterial,
} from './material'
import { MaterialSummary } from './MaterialSummary'
import { Modal } from './ui'

type Sources = Awaited<ReturnType<typeof materialsApi.sources>>
type Row = ReturnType<typeof checkDuplicates>[number]

function SelectionBox({
  ids,
  selected,
  change,
  label,
  busy,
}: {
  ids: string[]
  selected: Set<string>
  change: (keys: string[], checked: boolean) => void
  label: string
  busy: boolean
}) {
  const count = ids.filter((id) => selected.has(id)).length
  return (
    <input
      type="checkbox"
      aria-label={label}
      disabled={busy || !ids.length}
      ref={(node) => {
        if (node) node.indeterminate = count > 0 && count < ids.length
      }}
      checked={count > 0 && count === ids.length}
      onChange={(e) => change(ids, e.target.checked)}
    />
  )
}

function ImportRow({
  row: { item, duplicate },
  checked,
  toggle,
  busy,
}: {
  row: Row
  checked: boolean
  toggle: (checked: boolean) => void
  busy: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const long =
    item.kind !== 'photo' && Object.values(item.data).some((v) => v.length > 38 || v.includes('\n'))
  return (
    <div className={'import-row' + (checked ? ' selected' : '') + (duplicate ? ' duplicate' : '')}>
      <label>
        <input
          type="checkbox"
          aria-label={'选择' + materialName(item)}
          checked={checked}
          disabled={!!duplicate || busy}
          onChange={(e) => toggle(e.target.checked)}
        />
        <MaterialSummary item={item} full={!long || expanded} />
        {duplicate && <small>{duplicate}</small>}
      </label>
      {long && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起' : '展开详情'}
        </button>
      )}
    </div>
  )
}

export function ResumeImport({ close, done }: { close: () => void; done: (result: BatchResult) => void }) {
  const [data, setData] = useState<{ sources: Sources; existing: SavedMaterial[] } | null>(null)
  const [sourceId, setSourceId] = useState('')
  const [selected, setSelected] = useState(new Set<string>())
  const [showHidden, setShowHidden] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let cancelled = false
    Promise.all([materialsApi.sources(), materialsApi.list()])
      .then(([sources, existing]) => {
        if (!cancelled) setData({ sources, existing })
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const source = data?.sources.find((s) => s.doc.id === sourceId)
  const rows = useMemo(
    () => (source && data ? checkDuplicates(resumeMaterials(source.doc), data.existing) : []),
    [source, data],
  )
  const hidden = rows.filter((row) => row.item.hidden)
  const visible = showHidden ? rows : rows.filter((row) => !row.item.hidden)
  const available = (list: Row[]) => list.filter((row) => !row.duplicate).map((row) => row.item.id)
  const ids = available(visible)
  const duplicates = visible.length - ids.length
  const groups = new Map<MaterialKind, Row[]>()
  for (const row of visible) {
    const kind = row.item.kind
    if (!groups.has(kind)) groups.set(kind, [])
    groups.get(kind)!.push(row)
  }

  function change(keys: string[], checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const key of keys) {
        if (checked) next.add(key)
        else next.delete(key)
      }
      return next
    })
  }

  async function submit() {
    if (!source || !selected.size || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await materialsApi.importFromResume({
        resumeId: source.doc.id,
        revision: source.revision,
        keys: [...selected],
      })
      done({ imported: result.imported, skipped: duplicates + result.skipped })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal
      title="从已有简历导入"
      wide
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="resume-import">
        {!data ? (
          !error && (
            <p className="material-state" role="status">
              正在读取简历…
            </p>
          )
        ) : !data.sources.length ? (
          <p className="material-state">还没有简历，请先在「我的简历」中新建或导入一份。</p>
        ) : (
          <>
            <label className="field">
              选择简历
              <select
                aria-label="选择简历"
                value={sourceId}
                disabled={busy}
                onChange={(e) => {
                  setSourceId(e.target.value)
                  setSelected(new Set())
                  setShowHidden(false)
                  setError('')
                }}
              >
                <option value="" disabled>
                  请选择一份简历
                </option>
                {data.sources.map(({ doc }) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                    {doc.example ? '（示例）' : ''}
                    {doc.info.name && ' · ' + doc.info.name} ·{' '}
                    {new Date(doc.edited).toLocaleDateString('zh-CN')}
                  </option>
                ))}
              </select>
            </label>
            {!source ? (
              <p className="picker-tip">选择简历后，可按模块或逐条勾选。重复资料会自动跳过。</p>
            ) : (
              <>
                {rows.length > 0 && (
                  <div className="import-tools">
                    <label>
                      <SelectionBox
                        ids={ids}
                        selected={selected}
                        change={change}
                        busy={busy}
                        label="全选"
                      />
                      全选
                    </label>
                    {duplicates > 0 && (
                      <span>
                        {ids.length ? '自动跳过 ' + duplicates + ' 条重复资料' : '全部重复，无需导入'}
                      </span>
                    )}
                    {hidden.length > 0 && (
                      <label>
                        <input
                          type="checkbox"
                          checked={showHidden}
                          disabled={busy}
                          onChange={(e) => {
                            setShowHidden(e.target.checked)
                            if (!e.target.checked) change(available(hidden), false)
                          }}
                        />
                        显示隐藏模块（{hidden.length} 条）
                      </label>
                    )}
                  </div>
                )}
                <div className="import-list" key={sourceId}>
                  {!visible.length && (
                    <p className="material-state">
                      {hidden.length
                        ? '勾选「显示隐藏模块」可查看隐藏的资料。'
                        : '这份简历还没有可导入的资料。'}
                    </p>
                  )}
                  {[...groups].map(([kind, list]) => {
                    const name = kindName(kind)
                    const keys = available(list)
                    return (
                      <section key={kind} aria-label={name}>
                        <h3>
                          {name}
                          {list[0].item.hidden && <span>已隐藏</span>}
                          {keys.length > 1 && (
                            <label>
                              <SelectionBox
                                ids={keys}
                                busy={busy}
                                selected={selected}
                                change={change}
                                label={'全选' + name}
                              />
                              全选本组
                            </label>
                          )}
                        </h3>
                        {list.map((row) => (
                          <ImportRow
                            key={row.item.id}
                            row={row}
                            busy={busy}
                            checked={selected.has(row.item.id)}
                            toggle={(checked) => change([row.item.id], checked)}
                          />
                        ))}
                      </section>
                    )
                  })}
                </div>
              </>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="material-error">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="btn" onClick={close} disabled={busy}>
            取消
          </button>
          <button className="btn primary" disabled={!selected.size || busy} onClick={submit}>
            {busy ? '导入中…' : '确认导入（' + selected.size + '）'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
