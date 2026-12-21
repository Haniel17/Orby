import { FX_URL, readFx } from '@/lib/fx'

// Today's USD → INR rate for the app. Cached for 6 hours by Vercel, so the bank's server is asked a few times a day
// whatever the number of people opening Orby.
export async function GET() {
  try {
    const res = await fetch(FX_URL, { next: { revalidate: 21600 }, signal: AbortSignal.timeout(8000) })
    const fx = res.ok ? readFx(await res.json()) : null
    // Same shape as the feed, so the app checks it with the same readFx.
    if (fx)
      return Response.json(
        { date: fx.date, rates: { INR: fx.rate } },
        { headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' } },
      )
  } catch {
    // Falls through: the app keeps the last rate it saved.
  }
  return Response.json({ error: 'Rate unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
}
