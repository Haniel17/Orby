import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LOOKS, type Look } from '@/lib/themes'

const themesCss = readFileSync(fileURLToPath(new URL('../src/app/themes.css', import.meta.url)), 'utf8')
const globalsCss = readFileSync(fileURLToPath(new URL('../src/app/globals.css', import.meta.url)), 'utf8')

const TOKENS = [
  '--bg',
  '--surface',
  '--surface-2',
  '--text',
  '--muted',
  '--accent',
  '--on-accent',
  '--pastel-1',
  '--pastel-2',
  '--pastel-3',
  '--pastel-4',
  '--danger',
  '--success',
  '--warning',
  '--border',
  '--radius-card',
  '--radius-pill',
  '--header-from',
  '--header-to',
  '--on-header',
  '--on-pastel',
  '--font-sans',
]

const decls = new Map<string, string>()
for (const d of (themesCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) decls.set(d[1], d[2].trim())
const get = (t: string) => decls.get(t)!

function luminance(hex: string): number {
  const h = hex.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`not a 6-digit hex colour: ${hex}`)
  const [r, g, b] = [0, 2, 4]
    .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('design tokens', () => {
  it('declares every token once, on :root', () => {
    expect(TOKENS.filter(t => !decls.has(t))).toEqual([])
    expect(themesCss).not.toMatch(/data-theme/)
  })

  it('body text and muted text meet WCAG AA (4.5:1) on page, card and inset backgrounds', () => {
    for (const bg of ['--bg', '--surface', '--surface-2']) {
      expect(contrast(get('--text'), get(bg)), `text on ${bg}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(get('--muted'), get(bg)), `muted on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('status colours meet WCAG AA on cards', () => {
    for (const t of ['--danger', '--success', '--warning']) {
      expect(contrast(get(t), get('--surface')), `${t} on surface`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('on-accent, on-pastel and on-header ink meet WCAG AA on their fills', () => {
    expect(contrast(get('--on-accent'), get('--accent'))).toBeGreaterThanOrEqual(4.5)
    for (const n of [1, 2, 3, 4]) expect(contrast(get('--on-pastel'), get(`--pastel-${n}`)), `pastel-${n}`).toBeGreaterThanOrEqual(4.5)
    for (const t of ['--header-from', '--header-to']) expect(contrast(get('--on-header'), get(t)), t).toBeGreaterThanOrEqual(4.5)
  })
})

describe('investments market look', () => {
  const block = themesCss.match(/:root\.theme-market\s*\{([^}]*)\}/)?.[1] ?? ''
  const market = new Map<string, string>()
  for (const d of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) market.set(d[1], d[2].trim())
  const m = (t: string) => market.get(t)!

  it('is scoped to the Investments marker and overrides the colours', () => {
    for (const t of ['--bg', '--surface', '--surface-2', '--text', '--muted', '--accent', '--on-accent', '--success', '--danger'])
      expect(market.has(t), t).toBe(true)
  })

  it('keeps text, muted text, status colours and accent ink at WCAG AA', () => {
    for (const bg of ['--bg', '--surface', '--surface-2']) {
      expect(contrast(m('--text'), m(bg)), `text on ${bg}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(m('--muted'), m(bg)), `muted on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
    for (const t of ['--danger', '--success', '--warning']) expect(contrast(m(t), m('--surface')), t).toBeGreaterThanOrEqual(4.5)
    expect(contrast(m('--on-accent'), m('--accent'))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('dark mode', () => {
  const block = themesCss.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\.theme-light\)\s*\{([^}]*)\}/)?.[1] ?? ''
  const chosen = themesCss.match(/:root\.theme-dark\s*\{([^}]*)\}/)?.[1] ?? ''
  const norm = (css: string) => css.replace(/\s+/g, ' ').trim()

  it('looks the same whether dark comes from the device or the Theme switch', () => {
    expect(norm(chosen)).toBe(norm(block))
  })
  const dark = new Map<string, string>()
  for (const d of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) dark.set(d[1], d[2].trim())
  const k = (t: string) => dark.get(t)!

  it('follows the system setting and overrides the page colours', () => {
    expect(block).toMatch(/color-scheme:\s*dark/)
    for (const t of [
      '--bg',
      '--surface',
      '--surface-2',
      '--text',
      '--muted',
      '--accent',
      '--on-accent',
      '--danger',
      '--success',
      '--warning',
    ])
      expect(dark.has(t), t).toBe(true)
  })

  it('keeps text, muted text, status colours and accent ink at WCAG AA', () => {
    for (const bg of ['--bg', '--surface', '--surface-2']) {
      expect(contrast(k('--text'), k(bg)), `text on ${bg}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(k('--muted'), k(bg)), `muted on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
    for (const t of ['--danger', '--success', '--warning']) expect(contrast(k(t), k('--surface')), t).toBeGreaterThanOrEqual(4.5)
    expect(contrast(k('--on-accent'), k('--accent'))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('the looks in Settings', () => {
  const read = (sel: string) => {
    const at = themesCss.indexOf(`${sel} {`)
    const block = at < 0 ? '' : themesCss.slice(at, themesCss.indexOf('}', at))
    return Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(d => [d[1], d[2].trim()]))
  }
  it.each(Object.keys(LOOKS) as Look[])('%s matches its preview and stays readable', look => {
    const { dark, swatch } = LOOKS[look]
    const c: Record<string, string> = { ...read(':root'), ...(dark ? read(':root.theme-dark') : {}), ...read(`:root.look-${look}`) }
    expect(['--bg', '--surface', '--accent', '--pastel-1', '--pastel-2'].map(t => c[t])).toEqual([...swatch])
    const pairs: [string, string][] = [
      ...['--bg', '--surface', '--surface-2'].flatMap(b => [['--text', b] as [string, string], ['--muted', b] as [string, string]]),
      ...['--danger', '--success', '--warning'].map(t => [t, '--surface'] as [string, string]),
      ...[1, 2, 3, 4].map(n => ['--on-pastel', `--pastel-${n}`] as [string, string]),
      ['--on-accent', '--accent'],
      ['--on-hero', '--hero'],
    ]
    for (const [ink, on] of pairs) expect(contrast(c[ink], c[on]), `${ink} on ${on}`).toBeGreaterThanOrEqual(4.5)
  })
})

describe('global css', () => {
  it('disables motion under prefers-reduced-motion', () => {
    expect(globalsCss).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
  })
})
