import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const sent = vi.hoisted(() => ({ options: [] as Record<string, unknown>[], mail: [] as Record<string, unknown>[] }))
vi.mock('nodemailer', () => ({
  default: {
    createTransport: (o: Record<string, unknown>) => {
      sent.options.push(o)
      return { sendMail: async (m: Record<string, unknown>) => void sent.mail.push(m) }
    },
  },
}))

beforeEach(() => {
  vi.resetModules()
  sent.options.length = sent.mail.length = 0
  for (const k of ['RESEND_API_KEY', 'MAIL_FROM', 'GMAIL_USER', 'GMAIL_APP_PASSWORD']) vi.stubEnv(k, '')
})
afterEach(() => vi.unstubAllEnvs())

test('with nothing set, email is off', async () => {
  const { mailReady, sendMail } = await import('../src/lib/mailer')
  expect(mailReady()).toBe(false)
  await expect(sendMail('a@example.test', 's', 't')).rejects.toThrow('not set up')
})

test('Resend is used only once it has both its key and an address to send from', async () => {
  vi.stubEnv('GMAIL_USER', 'owner@example.test')
  vi.stubEnv('GMAIL_APP_PASSWORD', 'x')
  vi.stubEnv('RESEND_API_KEY', 'key')
  let mailer = await import('../src/lib/mailer')
  await mailer.sendMail('a@example.test', 's', 't')
  expect(sent.options[0]).toMatchObject({ service: 'gmail', auth: { user: 'owner@example.test' } })
  expect(sent.mail[0].from).toEqual({ name: 'Orby', address: 'owner@example.test' })

  vi.stubEnv('MAIL_FROM', 'hello@orby.test')
  vi.resetModules()
  mailer = await import('../src/lib/mailer')
  await mailer.sendMail('a@example.test', 's', 't')
  expect(sent.options[1]).toMatchObject({ host: 'smtp.resend.com', port: 465, secure: true, auth: { user: 'resend', pass: 'key' } })
  expect(sent.options[1]).not.toHaveProperty('service')
  expect(sent.mail[1].from).toEqual({ name: 'Orby', address: 'hello@orby.test' })
})
