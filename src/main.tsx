import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import './base.css'
import { Library } from './Library'
import { Editor } from './Editor'
import { Confirmation, Modal } from './ui'
import { blank, uid, uniqueTitle, type Resume } from './model'
import { download, restore } from './storage'
import { loadLibrary, SaveQueue, type LibraryState, type SaveStatus, type SavedResume } from './api'
import { VersionHistory } from './VersionHistory'
import { PdfImport } from './PdfImport'

function App({ initial }: { initial: LibraryState }) {
  const [docs, setDocs] = useState(() => initial.entries.map((entry) => entry.doc))
  const [pending, setPending] = useState(new Map<string, string>())
  const [queue] = useState(
    () =>
      new SaveQueue(initial.entries, (id, state, error) => {
        setPending((prev) => {
          const next = new Map(prev)
          if (state === 'saved') next.delete(id)
          else next.set(id, error ?? '')
          return next
        })
      }),
  )
  const [warning, setWarning] = useState(initial.warning)
  const [hash, setHash] = useState(location.hash)
  const [message, setMessage] = useState(initial.notice)
  const [renaming, rename] = useState<Resume | null>(null)
  const [title, setTitle] = useState('')
  const [deleting, remove] = useState<Resume | null>(null)
  const [history, setHistory] = useState<Resume>()
  const [pdf, setPdf] = useState<File>()
  const [editorKey, resetEditor] = useState(0)
  const [, view, id] = hash.split('/')
  const current = (view === 'edit' || view === 'preview') && docs.find((d) => d.id === id)
  const gallery = view === 'templates'
  const materials = view === 'materials'
  const trash = view === 'trash'
  const preview = view === 'preview'

  useEffect(() => {
    function follow() {
      setHash(location.hash)
      rename(null)
      remove(null)
      setHistory(undefined)
      setPdf(undefined)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  useEffect(() => {
    document.title =
      (current
        ? current.title
        : gallery
          ? '简历模板'
          : materials
            ? '个人资料库'
            : trash
              ? '回收站'
              : '我的简历') + ' · ForOffer'
  }, [current, gallery, materials, trash])
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 2800)
    return () => window.clearTimeout(timer)
  }, [message])
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    if (pending.size) window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [pending.size])

  function update(doc: Resume) {
    setDocs((list) => [doc, ...list.filter((d) => d.id !== doc.id)])
    queue.enqueue(doc)
  }
  function edit(doc: Resume) {
    update({ ...doc, example: false, edited: Date.now() })
  }
  function add(doc: Resume) {
    edit(doc)
    location.hash = '/edit/' + doc.id
  }
  function acceptSaved(entry: SavedResume) {
    queue.adopt(entry)
    setDocs((prev) => [entry.doc, ...prev.filter((d) => d.id !== entry.doc.id)])
  }
  function startRename(doc: Resume) {
    setTitle(doc.title)
    rename(doc)
  }
  function duplicate(doc: Resume) {
    const copy = structuredClone(doc)
    edit({ ...copy, id: uid(), starred: false, title: uniqueTitle(docs, doc.title + ' 副本') })
    setMessage('已创建简历副本')
  }
  async function deleteDoc(doc: Resume) {
    try {
      await queue.remove(doc.id)
      setDocs((prev) => prev.filter((d) => d.id !== doc.id))
      setMessage('简历已移到回收站')
    } catch (error) {
      setMessage('删除失败。' + (error as Error).message)
    }
    remove(null)
  }
  async function importFile(file: File) {
    try {
      const restored = restore(await file.text())
      add({ ...restored, id: uid(), title: uniqueTitle(docs, restored.title) })
      setMessage('已导入简历备份')
    } catch {
      setMessage('导入失败，请选择 ForOffer 导出的 JSON 备份文件')
    }
  }
  const failed = docs.find((d) => pending.get(d.id))
  const problem = failed ? '「' + failed.title + '」未保存。' + pending.get(failed.id) : warning
  const status: SaveStatus = pending.has(id) ? (pending.get(id) ? 'failed' : 'saving') : 'saved'
  return (
    <>
      {current ? (
        <Editor
          key={current.id + '-' + editorKey}
          doc={current}
          history={() => setHistory(current)}
          preview={preview}
          update={edit}
          notify={setMessage}
          status={status}
          rename={() => startRename(current)}
        />
      ) : (
        <Library
          docs={docs}
          gallery={gallery}
          materials={materials}
          trash={trash}
          recover={acceptSaved}
          history={setHistory}
          importPdf={setPdf}
          notify={setMessage}
          create={(name, t) => add(blank(name, t))}
          change={update}
          error={!!problem}
          rename={startRename}
          remove={remove}
          duplicate={duplicate}
          importFile={importFile}
        />
      )}
      {history && (
        <VersionHistory
          doc={history}
          queue={queue}
          close={() => setHistory(undefined)}
          restored={(entry) => {
            acceptSaved(entry)
            resetEditor((v) => v + 1)
            setHistory(undefined)
            setMessage('已恢复所选版本，恢复前的简历已备份')
          }}
          copy={(doc) => {
            setHistory(undefined)
            add({ ...doc, id: uid(), starred: false, title: uniqueTitle(docs, doc.title + ' 副本') })
            setMessage('已另存为新简历')
          }}
        />
      )}
      {pdf && (
        <PdfImport
          file={pdf}
          close={() => setPdf(undefined)}
          create={(doc) => {
            setPdf(undefined)
            add({ ...doc, title: uniqueTitle(docs, doc.title) })
            setMessage('已从 PDF 创建简历，请核对内容和排版')
          }}
        />
      )}
      {renaming && (
        <Modal title="重命名简历" close={() => rename(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (title.trim()) {
                edit({ ...renaming, title: title.trim() })
                rename(null)
              }
            }}
          >
            <label className="field">
              简历名称
              <input type="text" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="actions">
              <button type="button" className="btn" onClick={() => rename(null)}>
                取消
              </button>
              <button className="btn primary" disabled={!title.trim()}>
                保存
              </button>
            </div>
          </form>
        </Modal>
      )}
      {deleting && (
        <Confirmation
          title="移到回收站？"
          note={'「' + deleting.title + '」及其历史版本将移到回收站，可以随时恢复。'}
          confirm={() => deleteDoc(deleting)}
          close={() => remove(null)}
        />
      )}
      {message && (
        <div className="toast" role="status">
          {message.includes('失败') ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          {message}
        </div>
      )}
      {problem && (
        <div className="error-bar" role="alert">
          <AlertCircle size={18} />
          {problem}
          {failed ? (
            <>
              <button onClick={() => download(failed)}>下载备份</button>
              <button onClick={() => queue.retry()}>重试</button>
            </>
          ) : (
            <button onClick={() => setWarning('')}>知道了</button>
          )}
        </div>
      )}
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
async function start() {
  root.render(<main className="startup">正在读取本机简历…</main>)
  try {
    const initial = await loadLibrary()
    root.render(<App initial={initial} />)
  } catch (error) {
    root.render(
      <main className="startup" role="alert">
        <AlertCircle />
        <h2>暂时无法打开简历库</h2>
        <p>{(error as Error).message} 浏览器中的旧数据未被修改。</p>
        <button className="btn primary" onClick={start}>
          重新连接
        </button>
      </main>,
    )
  }
}
void start()
