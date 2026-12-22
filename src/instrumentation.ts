import * as Sentry from '@sentry/nextjs'
import { safeEvent, SENTRY_DSN, SENTRY_OPTIONS } from '@/lib/errors'

// Server errors go to Sentry once NEXT_PUBLIC_SENTRY_DSN is set in Vercel; without it nothing is sent.
export function register() {
  if (SENTRY_DSN && process.env.NEXT_RUNTIME === 'nodejs')
    Sentry.init({
      ...SENTRY_OPTIONS,
      enableOpenTelemetrySetup: false,
      integrations: all => all.filter(i => i.name !== 'Http' && i.name !== 'ProcessSession'), // these count visits
      beforeSend: event => safeEvent(event),
    })
}

export const onRequestError = Sentry.captureRequestError
