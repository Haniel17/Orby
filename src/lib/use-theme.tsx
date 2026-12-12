'use client'

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { THEME_STORAGE_KEY, isThemeId, type ThemeId } from './themes'

interface ThemeApi {
  theme: ThemeId
  setTheme(t: ThemeId): void
}

const ThemeContext = createContext<ThemeApi | null>(null)

// The DOM attribute is the source of truth; the inline script in layout.tsx sets it before paint.
const listeners = new Set<() => void>()

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

function getSnapshot(): ThemeId {
  const value = document.documentElement.getAttribute('data-theme')
  return isThemeId(value) ? value : 'default'
}

// Server render and hydration both use 'default'; the real value is read after hydration.
function getServerSnapshot(): ThemeId {
  return 'default'
}

function setTheme(t: ThemeId): void {
  document.documentElement.setAttribute('data-theme', t)
  try {
    localStorage.setItem(THEME_STORAGE_KEY, t)
  } catch {
    // Storage may be blocked; the theme still applies for this visit.
  }
  listeners.forEach((notify) => notify())
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const api = useMemo(() => ({ theme, setTheme }), [theme])
  return <ThemeContext value={api}>{children}</ThemeContext>
}

export function useTheme(): ThemeApi {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
