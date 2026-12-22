// Profile pictures are checked, shrunk to 256px and saved with the account as a data URL. Everyone signed in sees
// them beside names on the Trail leaderboard (api/trail).
export const PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024
export const PHOTO_MAX_SIDE = 256

// Null when the file can be used; otherwise the message to show.
export function photoProblem(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP picture.'
  if (file.size > PHOTO_MAX_BYTES) return 'That picture is over 2 MB. Choose a smaller one.'
  return null
}

// Cropping: the picture sits in a square frame (side `frame`, in CSS px) and always covers it, so no edge shows.
// x and y move the picture's centre from the frame's centre; zoom 1 is the smallest size that still covers.
export interface Crop {
  zoom: number
  x: number
  y: number
}
export const ZOOM_MAX = 4

function coverSize(w: number, h: number, frame: number, zoom: number) {
  const s = (frame / Math.min(w, h)) * zoom
  return { w: w * s, h: h * s }
}

const between = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function clampCrop(w: number, h: number, frame: number, c: Crop): Crop {
  const zoom = between(c.zoom, 1, ZOOM_MAX)
  const d = coverSize(w, h, frame, zoom)
  const mx = (d.w - frame) / 2
  const my = (d.h - frame) / 2
  return { zoom, x: between(c.x, -mx, mx) + 0, y: between(c.y, -my, my) + 0 } // + 0 turns -0 into 0
}

// Where the picture lands on a square canvas of side `out` for a crop made in the frame.
export function cropRect(w: number, h: number, frame: number, c: Crop, out: number) {
  const k = out / frame
  const d = coverSize(w, h, frame, c.zoom)
  return { x: (out - d.w * k) / 2 + c.x * k, y: (out - d.h * k) / 2 + c.y * k, w: d.w * k, h: d.h * k }
}

// The cropped square at PHOTO_MAX_SIDE, as WebP (JPEG where the browser cannot write WebP).
export function croppedDataUrl(bitmap: ImageBitmap, frame: number, crop: Crop): string {
  const out = PHOTO_MAX_SIDE
  const canvas = document.createElement('canvas')
  canvas.width = out
  canvas.height = out
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No canvas support')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out, out)
  ctx.imageSmoothingQuality = 'high'
  const r = cropRect(bitmap.width, bitmap.height, frame, clampCrop(bitmap.width, bitmap.height, frame, crop), out)
  ctx.drawImage(bitmap, r.x, r.y, r.w, r.h)
  const webp = canvas.toDataURL('image/webp', 0.88)
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.88)
}

// A picture for the vision board, at most `side` px on its longer edge and `limit` characters as text.
export async function smallPicture(file: Blob, side: number, limit: number): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * k))
  canvas.height = Math.max(1, Math.round(bitmap.height * k))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No canvas support')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const quality of [0.8, 0.6, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length <= limit) return url
  }
  throw new Error('Too detailed')
}

// Only a picture the app itself made: a base64 image data URL, never a link that could load from elsewhere.
const PICTURE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/
export const isPicture = (x: unknown): x is string => typeof x === 'string' && PICTURE.test(x)

// How a person appears to others: first name and last initial, never the full name.
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'Someone'
  return words.length > 1 ? `${words[0]} ${Array.from(words[words.length - 1])[0].toUpperCase()}.` : words[0]
}
