'use client'

import { Check } from 'lucide-react'
import { THEMES } from '@/lib/themes'
import { useTheme } from '@/lib/use-theme'

// Each swatch sets data-theme on its own element, so it shows that theme's tokens whatever theme is active.
export function ThemePicker() {
  const { theme, setTheme } = useTheme()
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">Theme</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {THEMES.map(t => (
          <label
            key={t.id}
            className="relative flex min-w-0 cursor-pointer items-center gap-3 rounded-card border-2 border-transparent bg-surface-2 p-3 has-[:checked]:border-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
          >
            <input
              type="radio"
              name="theme"
              value={t.id}
              checked={theme === t.id}
              onChange={() => setTheme(t.id)}
              className="sr-only"
            />
            <span data-theme={t.id} aria-hidden="true" className="flex h-12 w-16 shrink-0 overflow-hidden rounded-xl border border-border bg-bg">
              <span className="flex-1 bg-bg" />
              <span className="flex-1 bg-surface" />
              <span className="flex-1 bg-accent" />
              <span className="flex-1 bg-pastel-1" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-text">{t.label}</span>
              <span className="block text-sm text-muted">{t.description}</span>
            </span>
            {theme === t.id && (
              <span aria-hidden="true" className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-accent text-on-accent">
                <Check className="size-4" />
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
