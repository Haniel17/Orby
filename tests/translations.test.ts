import { describe, expect, it } from 'vitest'
import { isLanguage, LANGUAGES, type Language } from '@/lib/languages'
import { words } from '@/lib/translations'

const SCRIPT: Record<Language, RegExp> = {
  hi: /\p{Script=Devanagari}/u,
  mr: /\p{Script=Devanagari}/u,
  ta: /\p{Script=Tamil}/u,
  te: /\p{Script=Telugu}/u,
  bn: /\p{Script=Bengali}/u,
}

describe('translations', () => {
  it.each(Object.keys(LANGUAGES) as Language[])('%s has every word, in its own script', language => {
    const w = words(language)
    expect(w.size).toBeGreaterThan(100)
    for (const [english, text] of w) expect(text, english).toMatch(SCRIPT[language])
  })
  it('knows its languages', () => {
    expect(isLanguage('hi')).toBe(true)
    for (const x of ['en', 'toString', undefined, 1]) expect(isLanguage(x)).toBe(false)
  })
})
