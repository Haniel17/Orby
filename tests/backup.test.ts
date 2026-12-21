import { describe, expect, it } from 'vitest'
import { sampleState } from '@/lib/sample-data'
import { backupFile, readBackup } from '@/lib/saved-state'

const FIXED = new Date(2026, 11, 21)

describe('backup files', () => {
  it('round-trips the whole state', () => {
    const s = sampleState(FIXED)
    expect(readBackup(backupFile(s, FIXED))).toEqual(readBackup(backupFile(readBackup(backupFile(s, FIXED))!, FIXED)))
    expect(readBackup(backupFile(s, FIXED))?.txns.length).toBe(s.txns.length)
  })
  it('refuses anything that is not an Orby backup', () => {
    const s = sampleState(FIXED)
    expect(readBackup('not json')).toBeNull()
    expect(readBackup(JSON.stringify(s))).toBeNull() // bare state, no label
    expect(readBackup(JSON.stringify({ format: 'orby-backup', state: null }))).toBeNull()
    expect(readBackup(JSON.stringify({ format: 'orby-backup', state: { ...s, txns: 'oops' } }))).toBeNull()
  })
})
