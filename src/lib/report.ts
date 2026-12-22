import * as Sentry from '@sentry/nextjs'
import { waitUntil } from '@vercel/functions'

// Server only. For a failure Orby carries on from (a reminder that did not send): logged, and sent to Sentry when it is
// set up, before Vercel pauses the server.
export function report(where: string, e: unknown) {
  console.error(where, e instanceof Error ? e.message : 'failed')
  if (!Sentry.getClient()) return
  Sentry.captureException(e, { tags: { where } })
  waitUntil(Sentry.flush(2000))
}
