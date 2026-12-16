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

// Scale so the longest side is at most max; pictures already small enough keep their size.
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) }
}

// Throws when the file cannot be decoded; the caller turns that into a message.
export async function pictureToDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file)
  try {
    const { w, h } = fitWithin(bitmap.width, bitmap.height, PHOTO_MAX_SIDE)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No canvas support')
    // A white base keeps transparent PNGs readable when they are saved as JPEG.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bitmap, 0, 0, w, h)
    const webp = canvas.toDataURL('image/webp', 0.85)
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    bitmap.close()
  }
}
