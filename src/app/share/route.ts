import { SHARED_KEY } from '@/lib/shared-text'

// Where Android's Share menu sends a message when Orby is installed (manifest.ts share_target). The text goes straight
// back to the phone, which holds it until the import sheet opens: nothing is stored or logged here, and it is never put
// in an address.
const TEXT_MAX = 100_000

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null)
  const text = ['title', 'text']
    .map(k => form?.get(k))
    .filter(v => typeof v === 'string')
    .join('\n')
    .slice(0, TEXT_MAX)
  const quoted = JSON.stringify(text).replace(/[<\u2028\u2029]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>Orby</title><script>try{sessionStorage.setItem('${SHARED_KEY}',${quoted})}catch(e){}location.replace('/finance/transactions?add=import')</script>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  )
}

export function GET(request: Request) {
  return Response.redirect(new URL('/finance/transactions?add=import', request.url))
}
