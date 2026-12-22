// Holds text shared to Orby (app/share/route.ts) on this device until the import sheet takes it.
export const SHARED_KEY = 'orby:shared'

export function takeSharedText(): string {
  try {
    const text = sessionStorage.getItem(SHARED_KEY) ?? ''
    sessionStorage.removeItem(SHARED_KEY)
    return text
  } catch {
    return ''
  }
}
