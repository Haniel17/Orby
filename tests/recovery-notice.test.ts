import { describe, it, expect } from 'vitest'
import { recoveryMessage } from '@/components/recovery-notice'

describe('recoveryMessage', () => {
  it('mentions the kept copy only when one was kept', () => {
    expect(recoveryMessage(true)).toBe("We couldn't read your saved data, so sample data is shown. A copy was kept on this device.")
    expect(recoveryMessage(false)).toBe("We couldn't read your saved data, so sample data is shown.")
  })
})
