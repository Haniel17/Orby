import { describe, expect, it } from 'vitest'
import type { ErrorEvent } from '@sentry/nextjs'
import { maskMessage, safeEvent } from '@/lib/errors'

describe('what an error report says', () => {
  it('masks anything that could be someone’s own words or amounts', () => {
    for (const m of [
      'Unexpected token \'R\', "Rent 4500 Asha" is not valid JSON',
      'invalid input syntax for type numeric: "4500 to Asha"',
      'No account for asha@example.test with 4,500.25 left',
      "Can't find 'Asha’s Rent' or `Asha 4500`",
      'Non-Error promise rejection captured with value: Asha 4500',
      'Object captured as promise rejection with keys: Asha, rent',
      'JSON Parse error: Unexpected identifier "Asha said "4500" here"',
      'Failed to load https://orby.test/share?text=Asha4500',
      'Bad amount ४५०० for “Asha”',
    ])
      expect(maskMessage(m), m).not.toMatch(/asha|rent|4500|4,500|४/i)
  })
  it('keeps the names of code, which say what broke', () => {
    expect(maskMessage("Cannot read properties of undefined (reading 'length')")).toBe(
      "Cannot read properties of undefined (reading 'length')",
    )
    expect(maskMessage("undefined is not an object (evaluating 'state.txns[0].id')")).toContain('state.txns[0].id')
    expect(maskMessage('Minified React error #418; visit https://react.dev/errors/418?args[]=Asha')).toBe('Minified React error #418')
  })
  it('drops every field it was not told to keep', () => {
    const secret = 'Asha 4500'
    const event = {
      type: undefined,
      event_id: 'e1',
      message: secret,
      user: { email: secret, ip_address: '1.2.3.4' },
      request: { url: secret, headers: { cookie: secret } },
      extra: { a: secret },
      breadcrumbs: [{ message: secret }],
      server_name: secret,
      tags: { where: 'db', other: secret },
      contexts: { state: { secret }, browser: { name: 'Safari' } },
      transaction: '/share?text=Asha 4500',
      exception: {
        values: [
          {
            type: 'Error',
            value: `"${secret}"`,
            stacktrace: { frames: [{ filename: '/share?text=Asha 4500', lineno: 3, vars: { secret } }] },
          },
        ],
      },
    } as unknown as ErrorEvent
    const out = safeEvent(event, '/share?text=Asha 4500', 'Safari')
    expect(JSON.stringify(out)).not.toMatch(/Asha|4500|1\.2\.3\.4/)
    expect(out.request).toEqual({ headers: { 'User-Agent': 'Safari' } })
    expect(out.tags).toEqual({ page: '/share', where: 'db' })
    expect(out.contexts?.browser).toEqual({ name: 'Safari' })
    expect(out.exception?.values?.[0].stacktrace?.frames?.[0]).toMatchObject({ filename: '/share', lineno: 3 })
  })
})
