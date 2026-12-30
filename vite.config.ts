import { defineConfig } from 'vite'
import { readFileSync, readdirSync, createReadStream } from 'node:fs'
import { extname, resolve } from 'node:path'

// Serve the same allowlisted PDF/OCR worker resources offline in development and builds.
const assets = new Map<string, string>()
function add(path: string, name: string) {
  assets.set('pdf-assets/' + name, resolve('node_modules', path))
}
for (const directory of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  const base = 'pdfjs-dist/' + directory
  for (const file of readdirSync('node_modules/' + base)) add(base + '/' + file, directory + '/' + file)
}
add('pdfjs-dist/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs')
add('pdfjs-dist/LICENSE', 'LICENSE_PDFJS')
add('tesseract.js/dist/worker.min.js', 'worker.min.js')
add('tesseract.js/dist/worker.min.js.LICENSE.txt', 'worker.min.js.LICENSE.txt')
add('tesseract.js-core/LICENSE', 'LICENSE_TESSERACT_CORE')
for (const file of ['tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'])
  add('tesseract.js-core/' + file, file)
for (const lang of ['chi_sim', 'eng']) {
  const name = lang + '.traineddata.gz'
  add('@tesseract.js-data/' + lang + '/4.0.0_best_int/' + name, name)
}
export default defineConfig({
  plugins: [
    {
      name: 'local-pdf-resources',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const file = assets.get((req.url || '').slice(1).split('?')[0])
          if (!file) return next()
          const ext = extname(file)
          res.setHeader(
            'Content-Type',
            ext === '.wasm'
              ? 'application/wasm'
              : ['.mjs', '.js'].includes(ext)
                ? 'text/javascript'
                : 'application/octet-stream',
          )
          createReadStream(file).on('error', next).pipe(res)
        })
      },
      generateBundle() {
        for (const [fileName, path] of assets)
          this.emitFile({ type: 'asset', fileName, source: readFileSync(path) })
      },
    },
  ],
})
