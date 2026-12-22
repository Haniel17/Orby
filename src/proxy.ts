import { NextResponse, type NextRequest } from 'next/server'
import { getSessionCookie } from 'better-auth/cookies'

// A quick cookie check only, so signed-out visitors land on the sign-in page. The real check is in /api/state,
// which refuses anyone without a valid session, so a forged cookie shows an empty shell and no data.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next()
  const url = new URL('/sign-in', request.url)
  if (request.nextUrl.pathname !== '/') url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search)
  return NextResponse.redirect(url)
}

export const config = {
  matcher: [
    '/',
    '/home/:path*',
    '/finance/:path*',
    '/investments/:path*',
    '/planner/:path*',
    '/tasks/:path*',
    '/fitness/:path*',
    '/wishlist/:path*',
    '/orbit/:path*',
    '/menu/:path*',
    '/modules/:path*',
    '/profile/:path*',
    '/leaderboard/:path*',
    '/play/:path*',
  ],
}
