import { appIcon } from '@/components/app-icon-image'

// The icon iPhone shows when Orby is added to the Home Screen.
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return appIcon(180)
}
