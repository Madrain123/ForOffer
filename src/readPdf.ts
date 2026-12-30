import { GlobalWorkerOptions, getDocument, Util } from 'pdfjs-dist'
import type { Worker } from 'tesseract.js'
import { pageText } from './pdfResume'

const files = new URL('/pdf-assets/', location.origin).href
GlobalWorkerOptions.workerSrc = files + 'pdf.worker.min.mjs'

export type PdfPage = { image: string; text: string; ocr: boolean }

async function localOcr() {
  const { createWorker, OEM } = await import('tesseract.js')
  return new Promise<Worker>((resolve, reject) => {
    createWorker(['chi_sim', 'eng'], OEM.LSTM_ONLY, {
      workerPath: files + 'worker.min.js',
      corePath: files,
      langPath: files,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: reject,
    }).then(resolve, reject)
  })
}

async function recognize(worker: Worker, canvas: HTMLCanvasElement, signal: AbortSignal) {
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true })
  const lines = data.blocks?.flatMap((block) => block.paragraphs.flatMap((p) => p.lines)) || []
  // Overlarge bold headings are often misread as Latin glyphs. Retry at a
  // smaller scale only for low-confidence scans and keep the stronger result.
  const oversized = lines.some((line) => line.bbox.y1 - line.bbox.y0 > 65 && line.confidence < 60)
  let best = data
  if (oversized || data.confidence < 65) {
    signal.throwIfAborted()
    const small = document.createElement('canvas')
    small.width = Math.round(canvas.width * 0.55)
    small.height = Math.round(canvas.height * 0.55)
    const ctx = small.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(canvas, 0, 0, small.width, small.height)
    const retry = await worker.recognize(small)
    if (
      retry.data.confidence > data.confidence &&
      retry.data.text.trim().length > data.text.trim().length * 0.6
    )
      best = retry.data
  }
  return best.text.replace(/(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g, '').trim()
}

export async function readPdf(
  file: File,
  signal: AbortSignal,
  status: (s: string) => void,
  forceOcr: boolean,
) {
  if (file.size > 25 * 1024 * 1024) throw Error('PDF 大小超过 25 MB，请先压缩文件。')
  const data = await file.arrayBuffer()
  signal.throwIfAborted()
  const task = getDocument({
    data,
    cMapUrl: files + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: files + 'standard_fonts/',
    wasmUrl: files + 'wasm/',
    iccUrl: files + 'iccs/',
    enableXfa: false,
  })
  let worker: Worker | undefined
  const stop = () => {
    void task.destroy()
    void worker?.terminate()
  }
  signal.addEventListener('abort', stop, { once: true })
  const pages: PdfPage[] = []
  try {
    const pdf = await task.promise
    if (pdf.numPages > 20) throw Error('简历最多导入 20 页，请先截取需要的页面。')
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted()
      const count = '第 ' + i + ' / ' + pdf.numPages + ' 页'
      status('正在解析' + count)
      const page = await pdf.getPage(i)
      const natural = page.getViewport({ scale: 1 })
      const { items } = await page.getTextContent()
      const parts = items.flatMap((item) => {
        if (!('str' in item) || !item.str.trim()) return []
        const [, , , , x, y] = Util.transform(natural.transform, item.transform)
        return [{ text: item.str.trim(), x, y, w: item.width, h: item.height }]
      })
      let text = pageText(parts, natural.width)
      const ocr =
        forceOcr ||
        !/[\p{L}\p{N}]/u.test(text) ||
        (text.match(/[\ufffd\ue000-\uf8ff]/g)?.length || 0) > text.length * 0.15
      const canvas = document.createElement('canvas')
      const viewport = page.getViewport({
        scale: (ocr ? 2400 : 1600) / Math.max(natural.width, natural.height),
      })
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport }).promise
      signal.throwIfAborted()
      if (ocr) {
        status('正在本机识别扫描文字 · ' + count)
        worker ??= await localOcr()
        signal.throwIfAborted()
        text = await recognize(worker, canvas, signal)
      }
      pages.push({ image: canvas.toDataURL('image/jpeg', 0.86), text, ocr })
      canvas.width = canvas.height = 0
      page.cleanup()
    }
    if (!pages.some((page) => page.text.trim())) throw Error('没有识别到可用文字，请换用清晰的 PDF。')
    return pages
  } catch (err) {
    if (err instanceof Error && err.name === 'PasswordException')
      throw Error('这份 PDF 已加密，请先在本机解锁后再导入。')
    if (err instanceof Error && (err.message.startsWith('简历最多') || err.message.startsWith('没有识别')))
      throw err
    throw Error('无法读取这份 PDF，请检查文件是否完整，或换一份可复制文字的 PDF。')
  } finally {
    signal.removeEventListener('abort', stop)
    await worker?.terminate()
    await task.destroy()
  }
}
