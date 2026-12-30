import { useEffect, useState } from 'react'
import { Trash2, Undo2 } from 'lucide-react'
import { resumeApi, type Trashed, type SavedResume } from './api'
import { Thumbnail } from './Paper'
import { Confirmation } from './ui'

export function Trash({
  recover,
  notify,
}: {
  recover: (item: SavedResume) => void
  notify: (text: string) => void
}) {
  const [items, setItems] = useState<Trashed[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<Trashed>()
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let ignore = false
    resumeApi
      .trash()
      .then((data) => {
        if (!ignore) setItems(data)
      })
      .catch((e) => {
        if (!ignore) setError(e.message)
      })
    return () => {
      ignore = true
    }
  }, [reload])
  async function apply(item: Trashed, purge: boolean) {
    if (busy) return
    setBusy(true)
    setDeleting(undefined)
    try {
      if (purge) await resumeApi.purge(item)
      else recover(await resumeApi.recover(item))
      setItems((prev) => prev?.filter((row) => row.doc.id !== item.doc.id))
      notify(purge ? '简历和历史版本已永久删除' : '已恢复到「我的简历」')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <div className="gallery-title">
        <h1>回收站</h1>
        <p>删除的简历和历史版本会一直保留，直到你将它们永久删除。</p>
      </div>
      {error ? (
        <div className="material-state" role="alert">
          {error}{' '}
          <button
            className="btn"
            onClick={() => {
              setError('')
              setReload((v) => v + 1)
            }}
          >
            重新加载
          </button>
        </div>
      ) : !items ? (
        <p className="material-state">正在读取回收站…</p>
      ) : items.length === 0 ? (
        <div className="empty">
          <Trash2 />
          <h3>回收站是空的</h3>
          <a href="#/">返回我的简历</a>
        </div>
      ) : (
        <div className="cards trash-cards">
          {items.map((item) => (
            <article key={item.doc.id} className="resume-card">
              <div className={'cover ' + item.doc.layout.template}>
                <Thumbnail doc={item.doc} />
              </div>
              <div className="trash-details">
                <h3>{item.doc.title}</h3>
                <p>删除于 {new Date(item.deletedAt).toLocaleString('zh-CN', { hour12: false })}</p>
                <div>
                  <button className="btn" disabled={busy} onClick={() => apply(item, false)}>
                    <Undo2 />
                    恢复简历
                  </button>
                  <button className="red" disabled={busy} onClick={() => setDeleting(item)}>
                    永久删除
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {deleting && (
        <Confirmation
          title="永久删除简历？"
          note={
            '「' + deleting.doc.title + '」和全部历史版本都会被永久删除，无法撤销。个人资料库不受影响。'
          }
          close={() => setDeleting(undefined)}
          confirm={() => apply(deleting, true)}
        />
      )}
    </section>
  )
}
