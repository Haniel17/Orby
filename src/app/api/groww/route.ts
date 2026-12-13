import { auth } from '@/lib/auth'
import { GrowwError, growwConfig, growwHoldings } from '@/lib/groww'
import type { Holding } from '@/lib/types'

// The Groww keys are the owner's own, so only the signed-in account with the owner's email sees these holdings.
// Everyone else is told Groww is off, the same answer as when no keys are set.

const FRESH_MS = 60_000 // prices move, but one look a minute is plenty and spares Groww's limits
let last: { at: number; holdings: Holding[] } | null = null

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const c = growwConfig()
  const headers = { 'Cache-Control': 'no-store' }
  if (!c || session.user.email.toLowerCase() !== c.ownerEmail) return Response.json({ status: 'off' }, { headers })

  const refresh = new URL(request.url).searchParams.has('refresh')
  if (last && !refresh && Date.now() - last.at < FRESH_MS) return Response.json({ status: 'ok', ...last }, { headers })
  try {
    last = { at: Date.now(), holdings: await growwHoldings(c) }
    return Response.json({ status: 'ok', ...last }, { headers })
  } catch (e) {
    const message = e instanceof GrowwError ? e.message : 'Could not reach Groww. Try again in a minute.'
    if (!(e instanceof GrowwError)) console.error('groww', e instanceof Error ? e.message : 'unknown error')
    return Response.json({ status: 'error', message }, { headers })
  }
}
