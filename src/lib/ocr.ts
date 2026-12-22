// Reads the text on a photo, entirely on the device: the picture is never uploaded. The reader (about 5 MB, served from
// public/ocr) downloads the first time it is used, then stays in the browser's cache.
const SIDE_MAX = 2000

export async function readPhoto(file: Blob, onProgress: (part: number) => void): Promise<string> {
  const { createWorker, OEM } = await import('tesseract.js')
  const picture = await createImageBitmap(file)
  const scale = Math.min(1, SIDE_MAX / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  const base = `${location.origin}/ocr`
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    workerBlobURL: false,
    logger: m => m.status === 'recognizing text' && onProgress(m.progress),
  })
  try {
    return (await worker.recognize(canvas)).data.text
  } finally {
    await worker.terminate()
  }
}
