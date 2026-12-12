import { describe, expect, it } from 'vitest'
import { initials } from '../src/components/avatar'

describe('initials', () => {
  it('uses the first letter of the first and last word', () => {
    expect(initials('Haniel Henry')).toBe('HH')
    expect(initials('Priya Ravi Shankar')).toBe('PS')
  })

  it('uses one letter for a single word and ? for an empty name', () => {
    expect(initials('Haniel')).toBe('H')
    expect(initials('   ')).toBe('?')
  })

  it('keeps accented letters whole and upper-cases them', () => {
    expect(initials('élise ñandú')).toBe('ÉÑ')
  })
})
