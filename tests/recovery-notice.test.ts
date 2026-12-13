import { describe, it, expect } from 'vitest'
import { recoveryMessage } from '@/components/recovery-notice'

describe('recoveryMessage', () => {
  it('names the kept copy only when one was kept, and warns that old data is replaced when no copy was kept', () => {
    expect(recoveryMessage(true)).toBe("We couldn't read your saved data, so sample data is shown. A copy was kept on this device.")
    expect(recoveryMessage(false)).toBe("We couldn't read your saved data, so sample data is shown. Your old data will be replaced when you make a change.")
  })
})
