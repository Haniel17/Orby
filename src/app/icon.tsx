import { appIcon } from '@/components/app-icon-image'

// Install icons for the web app manifest (manifest.ts), served at /icon/192 and /icon/512.
export const contentType = 'image/png'

export function generateImageMetadata() {
  return [192, 512].map(px => ({ id: String(px), size: { width: px, height: px }, contentType }))
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  return appIcon(Number(await id))
}
