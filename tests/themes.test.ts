import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { THEMES, THEME_INIT_SCRIPT, THEME_STORAGE_KEY, isThemeId } from '../src/lib/themes'

const themesCss = readFileSync(fileURLToPath(new URL('../src/app/themes.css', import.meta.url)), 'utf8')
const globalsCss = readFileSync(fileURLToPath(new URL('../src/app/globals.css', import.meta.url)), 'utf8')

const TOKENS = [
  '--bg', '--surface', '--surface-2', '--text', '--muted', '--accent', '--on-accent',
  '--pastel-1', '--pastel-2', '--pastel-3', '--pastel-4',
  '--danger', '--success', '--warning', '--border',
  '--radius-card', '--radius-pill', '--header-from', '--header-to', '--on-header', '--on-pastel', '--font-sans',
  '--rail', '--on-rail', '--rail-muted', '--rail-active',
]

function declarations(id: string): Map<string, string> {
  const decls = new Map<string, string>()
  const match = themesCss.match(new RegExp(`\\[data-theme="${id}"\\]\\s*\\{([^}]*)\\}`))
  if (!match) return decls
  for (const d of match[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) decls.set(d[1], d[2].trim())
  return decls
}

function luminance(hex: string): number {
  const h = hex.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`not a 6-digit hex colour: ${hex}`)
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// Runs the real no-flash script against a fake document and storage; returns the data-theme it sets.
function runInitScript(storage: { getItem(key: string): string | null } | 'throw'): string | undefined {
  const attrs: Record<string, string> = {}
  const doc = { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v } } }
  const ls = storage === 'throw' ? { getItem: () => { throw new Error('storage denied') } } : storage
  new Function('document', 'localStorage', THEME_INIT_SCRIPT)(doc, ls)
  return attrs['data-theme']
}

describe('theme registry', () => {
  it('lists the seven theme ids', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['default', 'her', 'professional', 'f1', 'midnight', 'ocean', 'sunrise'])
  })

  it('uses the orby:theme storage key', () => {
    expect(THEME_STORAGE_KEY).toBe('orby:theme')
  })

  it('isThemeId accepts only known ids', () => {
    expect(isThemeId('nope')).toBe(false)
    expect(isThemeId('DEFAULT')).toBe(false)
    expect(isThemeId(null)).toBe(false)
    expect(isThemeId(undefined)).toBe(false)
    expect(isThemeId('her')).toBe(true)
  })
})

describe('theme tokens', () => {
  for (const { id } of THEMES) {
    it(`${id} declares every token`, () => {
      const decls = declarations(id)
      expect(TOKENS.filter((t) => !decls.has(t))).toEqual([])
    })

    it(`${id} text on surface and on-accent on accent meet WCAG AA (4.5:1)`, () => {
      const decls = declarations(id)
      const textOnSurface = contrast(decls.get('--text')!, decls.get('--surface')!)
      const onAccent = contrast(decls.get('--on-accent')!, decls.get('--accent')!)
      expect(textOnSurface, `${id} text on surface`).toBeGreaterThanOrEqual(4.5)
      expect(onAccent, `${id} on-accent on accent`).toBeGreaterThanOrEqual(4.5)
    })

    it(`${id} on-pastel ink meets WCAG AA on every pastel`, () => {
      const decls = declarations(id)
      for (const n of [1, 2, 3, 4]) {
        expect(contrast(decls.get('--on-pastel')!, decls.get(`--pastel-${n}`)!), `${id} pastel-${n}`).toBeGreaterThanOrEqual(4.5)
      }
    })

    it(`${id} side menu text, quiet labels and active item meet WCAG AA on the menu panel`, () => {
      const decls = declarations(id)
      for (const t of ['--on-rail', '--rail-muted', '--rail-active']) {
        expect(contrast(decls.get(t)!, decls.get('--rail')!), `${id} ${t} on rail`).toBeGreaterThanOrEqual(4.5)
      }
    })

    it(`${id} on-header ink meets WCAG AA on both header gradient stops`, () => {
      const decls = declarations(id)
      const from = contrast(decls.get('--on-header')!, decls.get('--header-from')!)
      const to = contrast(decls.get('--on-header')!, decls.get('--header-to')!)
      expect(from, `${id} on-header on header-from`).toBeGreaterThanOrEqual(4.5)
      expect(to, `${id} on-header on header-to`).toBeGreaterThanOrEqual(4.5)
    })
  }
})

describe('no-flash init script', () => {
  it('applies a stored known theme id', () => {
    expect(runInitScript({ getItem: () => 'f1' })).toBe('f1')
  })

  it('falls back to default for an unknown stored id', () => {
    expect(runInitScript({ getItem: () => 'nope' })).toBe('default')
  })

  it('falls back to default when nothing is stored', () => {
    expect(runInitScript({ getItem: () => null })).toBe('default')
  })

  it('falls back to default when storage throws', () => {
    expect(runInitScript('throw')).toBe('default')
  })
})

describe('global css', () => {
  it('disables motion under prefers-reduced-motion', () => {
    expect(globalsCss).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
  })
})
