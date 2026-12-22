import type { ErrorEvent } from '@sentry/nextjs'

// What Sentry is told when something breaks. Orby holds people's money and days, so a report is built from the few
// fields listed here and nothing else: no user, IP, cookies, addresses, breadcrumbs or extra data, and messages have anything
// that could be someone's own words or amounts masked.

export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined

// Error messages can quote what they choked on ('"Rent 4500" is not valid JSON'). The names of code stay readable.
export function maskMessage(message: string): string {
  const react = /^Minified React error #\d+/.exec(message)
  if (react) return react[0] // the link after it carries the page's own text
  const code: string[] = []
  return message
    .replace(/\((?:reading|setting|evaluating|in) '[\w$.?()[\] ]+'\)/g, m => `\u0001${code.push(m) - 1}\u0002`)
    .replace(/(with (?:value|keys):)[^]*/, '$1 …')
    .replace(/"[^]*"|`[^]*`|“[^]*”|'[^]*'/g, '"…"')
    .replace(/\S+@\S+/g, '…')
    .replace(/https?:\/\/\S+/g, '…')
    .replace(/(?<!\u0001)\p{Nd}[\p{Nd},.]*/gu, '#')
    .replace(/\u0001(\d+)\u0002/g, (_, i) => code[Number(i)])
    .slice(0, 300)
}

// Page addresses can carry what someone shared or typed after the ? or #.
const bare = (url: string | undefined) => url?.replace(/[?#].*$/, '')

export function safeEvent(event: ErrorEvent, page?: string, userAgent?: string): ErrorEvent {
  const { browser, os, runtime } = event.contexts ?? {}
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    environment: event.environment,
    release: event.release,
    sdk: event.sdk,
    debug_meta: event.debug_meta, // matches the built code to its source
    transaction: bare(event.transaction),
    tags: { page: bare(page), where: event.tags?.where },
    contexts: { browser, os, runtime },
    request: userAgent ? { headers: { 'User-Agent': userAgent } } : undefined, // Sentry reads the browser and device from it
    exception: {
      values: event.exception?.values?.map(e => ({
        type: e.type,
        value: e.value && maskMessage(e.value),
        mechanism: e.mechanism && { type: e.mechanism.type, handled: e.mechanism.handled },
        stacktrace: {
          frames: e.stacktrace?.frames?.map(f => ({
            filename: bare(f.filename),
            abs_path: bare(f.abs_path),
            module: f.module,
            function: f.function,
            lineno: f.lineno,
            colno: f.colno,
            in_app: f.in_app,
          })),
        },
      })),
    },
  }
}

// Shared by the browser and the server. This version of Sentry collects everything unless told not to.
export const SENTRY_OPTIONS = {
  dsn: SENTRY_DSN,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
    frameContextLines: 0,
  },
  maxBreadcrumbs: 0,
  sendClientReports: false,
}
