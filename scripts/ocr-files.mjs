// Puts the receipt reader's files (src/lib/ocr.ts) under public/ocr, so they come from Orby itself and never a CDN.
// Runs before `next dev` and `next build`; the copies are not committed.
import { copyFileSync, mkdirSync } from 'node:fs'

const from = 'node_modules'
const to = 'public/ocr'
mkdirSync(to, { recursive: true })
for (const file of [
  'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
])
  copyFileSync(`${from}/${file}`, `${to}/${file.split('/').at(-1)}`)
