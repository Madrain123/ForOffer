import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText, LoaderCircle, ScanText } from 'lucide-react'
import { BasicInputs, EntryInputs } from './Fields'
import { Modal } from './ui'
import { hasContent, modules, type Resume } from './model'
import { parseResumeText } from './pdfResume'
import { checkResume } from './storage'
import type { PdfPage } from './readPdf'
import './pdfImport.css'

type Props = { file: File; close: () => void; create: (doc: Resume) => void }

export function PdfImport({ file, close, create }: Props) {
  const [progress, setProgress] = useState('正在读取本机 PDF…')
  const [error, setError] = useState('')
  const [pages, setPages] = useState<PdfPage[]>([])
  const [page, index] = useState(0)
  const [draft, setDraft] = useState<Resume>()
  const [raw, setRaw] = useState('')
  const [rawChanged, setRawChanged] = useState(false)
  const [source, setSource] = useState(false)
  const [original, showOriginal] = useState(false)
  const [force, setForce] = useState(false)
  const [ocrConfirm, setOcrConfirm] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [reparseConfirm, setReparseConfirm] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function read() {
      const { readPdf } = await import('./readPdf')
      const result = await readPdf(file, signal, setProgress, force)
      if (signal.aborted) return
      const text = result.map((p) => p.text).join('\n')
      const doc = parseResumeText(text, file.name.replace(/\.pdf$/i, '').slice(0, 80))
      setRaw(text)
      setRawChanged(false)
      setDraft(doc)
      setDirty(false)
      setSource(false)
      setPages(result)
    }
    read()
      .catch((err) => {
        if (!signal.aborted) setError(err.message)
      })
      .finally(() => {
        if (!signal.aborted) setProgress('')
      })
    return () => controller.abort()
  }, [file, force])
  function change(next: Resume) {
    setDraft(next)
    setDirty(true)
    setError('')
  }
  function reparse() {
    setDraft(parseResumeText(raw, draft!.title))
    setRawChanged(false)
    setDirty(false)
    setSource(false)
    setReparseConfirm(false)
    setError('')
  }
  function finish() {
    if (!draft) return
    const result = { ...draft, title: draft.title.trim() }
    try {
      checkResume(result)
    } catch {
      setError('部分字段超出长度或格式限制，请核对后再导入。')
      return
    }
    create(result)
  }
  const ocr = pages.some((p) => p.ocr)
  const ready = draft && pages.length > 0 && !progress
  return (
    <Modal wide title="导入 PDF 简历" close={close}>
      {ready ? (
        <div className={'pdf-manager' + (original ? ' show-original' : '')}>
          <div className="pdf-summary">
            <FileText size={17} />
            <strong title={file.name}>{file.name}</strong>
            <span>
              {pages.length} 页 · {draft.sections.length} 个经历模块{ocr ? ' · 已用 OCR' : ''}
            </span>
            <button className="pdf-toggle" onClick={() => showOriginal(!original)}>
              {original ? '核对内容' : '查看原件'}
            </button>
          </div>
          <div className="pdf-review">
            <div className="pdf-original">
              <div className="pdf-nav">
                <button
                  aria-label="上一页"
                  className="icon"
                  disabled={!page}
                  onClick={() => index(page - 1)}
                >
                  <ChevronLeft />
                </button>
                <span>
                  PDF 原件　{page + 1} / {pages.length}
                </span>
                <button
                  aria-label="下一页"
                  className="icon"
                  disabled={page === pages.length - 1}
                  onClick={() => index(page + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              <div key={page} className="pdf-image">
                <img src={pages[page].image} alt={'原件第 ' + (page + 1) + ' 页'} />
              </div>
            </div>
            <div className="pdf-form">
              <div className="pdf-tabs">
                <button
                  aria-pressed={!source}
                  disabled={rawChanged && !raw.trim()}
                  onClick={() => {
                    if (!rawChanged) setSource(false)
                    else if (dirty) setReparseConfirm(true)
                    else reparse()
                  }}
                >
                  核对内容
                </button>
                <button aria-pressed={source} onClick={() => setSource(true)}>
                  识别原文
                </button>
                {!force && (
                  <button onClick={() => setOcrConfirm(true)}>
                    <ScanText size={15} />
                    重新识别
                  </button>
                )}
              </div>
              {source ? (
                <div className="pdf-text">
                  <p>可修改文字和模块标题，再重新解析。每个模块标题请单独占一行。</p>
                  <textarea
                    aria-label="识别原文"
                    value={raw}
                    onChange={(e) => {
                      setRaw(e.target.value)
                      setRawChanged(true)
                    }}
                  />
                  <button
                    className="btn primary"
                    disabled={!raw.trim()}
                    onClick={() => (dirty ? setReparseConfirm(true) : reparse())}
                  >
                    重新解析原文
                  </button>
                </div>
              ) : (
                <div className="pdf-fields">
                  <label className="field">
                    简历名称
                    <input
                      aria-label="简历名称"
                      maxLength={80}
                      value={draft.title}
                      onChange={(e) => change({ ...draft, title: e.target.value })}
                    />
                  </label>
                  <details open>
                    <summary>基本信息</summary>
                    <BasicInputs
                      data={draft.info}
                      change={(data) => change({ ...draft, info: { ...draft.info, ...data } })}
                    />
                  </details>
                  {!draft.sections.length && (
                    <p>未识别到经历模块。可以在「识别原文」中补上模块标题后重新解析。</p>
                  )}
                  {draft.sections.map((s, si) => (
                    <details open key={s.kind}>
                      <summary>
                        {modules[s.kind].name}
                        <small>{s.items.length} 条</small>
                      </summary>
                      {s.items.map((item, ii) => (
                        <div className="pdf-entry" key={item.id}>
                          <EntryInputs
                            kind={s.kind}
                            data={item.data}
                            change={(data) =>
                              change({
                                ...draft,
                                sections: draft.sections.map((section, i) =>
                                  i !== si
                                    ? section
                                    : {
                                        ...section,
                                        items: section.items.map((it, j) =>
                                          j !== ii ? it : { ...it, data },
                                        ),
                                      },
                                ),
                              })
                            }
                          />
                        </div>
                      ))}
                    </details>
                  ))}
                </div>
              )}
            </div>
          </div>
          {error && (
            <p role="alert" className="material-error">
              {error}
            </p>
          )}
          <div className="actions">
            <p>
              {ocr
                ? '扫描文字可能有误，请核对姓名、日期和联系方式。'
                : '请核对识别内容。照片和原始排版不会自动导入。'}
            </p>
            <button className="btn" onClick={close}>
              取消
            </button>
            <button
              className="btn primary"
              disabled={source || !draft.title.trim() || !hasContent(draft)}
              onClick={finish}
            >
              确认导入
            </button>
          </div>
        </div>
      ) : (
        <>
          {progress ? (
            <div className="pdf-progress" role="status">
              <LoaderCircle />
              {progress}
              <small>文件只在本机处理，确认前不会保存。</small>
            </div>
          ) : (
            <p className="confirm-text" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button className="btn" onClick={close}>
              {progress ? '取消' : '返回'}
            </button>
          </div>
        </>
      )}
      {ocrConfirm && (
        <Modal title="使用 OCR 重新识别？" close={() => setOcrConfirm(false)}>
          <p className="confirm-text">
            将逐页识别 PDF 里的图片和文字，适合扫描件或乱码文件。重新识别后会替换当前的核对内容。
          </p>
          <div className="actions">
            <button className="btn" onClick={() => setOcrConfirm(false)}>
              取消
            </button>
            <button
              className="btn primary"
              onClick={() => {
                setOcrConfirm(false)
                setError('')
                setProgress('正在启动本机文字识别…')
                setForce(true)
              }}
            >
              开始识别
            </button>
          </div>
        </Modal>
      )}
      {reparseConfirm && (
        <Modal title="重新解析原文？" close={() => setReparseConfirm(false)}>
          <p className="confirm-text">核对内容中的手动修改将被重新解析的结果替换。</p>
          <div className="actions">
            <button className="btn" onClick={() => setReparseConfirm(false)}>
              取消
            </button>
            <button className="btn primary" onClick={reparse}>
              确认重新解析
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  )
}
