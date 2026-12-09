// Cloudflare Pages Function: GET /api/preview?url=<Airbnb link>
// Reads ONLY the link-preview info (the same thing iMessage shows) from an Airbnb listing page.
// Runs only when the app is hosted on Cloudflare Pages (free plan). On GitHub Pages this path
// doesn't exist and the app falls back to "How many bedrooms?".
import { extractUrl, isAirbnbUrl, parseListing, type ListingPreview } from '../../src/lib/listing.ts'

const MAX_REDIRECTS = 4
const MAX_BYTES = 2_000_000
const TIMEOUT_MS = 8000

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  return handlePreview(context.request, fetch)
}

/** Separate from onRequestGet so tests can pass a fake fetch. */
export async function handlePreview(request: Request, doFetch: Fetcher): Promise<Response> {
  const pasted = new URL(request.url).searchParams.get('url') ?? ''
  const start = extractUrl(pasted)
  if (!start || !isAirbnbUrl(start)) return json({ error: 'not_airbnb' }, 400)

  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default
  const cacheKey = new Request(`https://bunk-cache.invalid/preview?u=${encodeURIComponent(start)}`)
  if (cache) {
    const hit = await cache.match(cacheKey)
    if (hit) return hit
  }

  let url = start
  let res: Response | null = null
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      res = await doFetch(url, {
        redirect: 'manual',
        headers: {
          'User-Agent': 'BunkLinkPreview/1.0 (link preview for a group trip room-picking app)',
          Accept: 'text/html',
          'Accept-Language': 'en-US,en;q=0.8',
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      const loc = res.headers.get('location')
      if (res.status >= 300 && res.status < 400 && loc) {
        const next = new URL(loc, url).toString()
        if (!isAirbnbUrl(next)) return json({ error: 'not_airbnb' }, 400) // never follow off Airbnb
        url = next
        continue
      }
      break
    }
  } catch {
    return json({ error: 'fetch_failed' }, 502)
  }
  if (!res || !res.ok) return json({ error: 'fetch_failed', status: res?.status ?? 0 }, 502)

  const html = await readText(res, MAX_BYTES)
  const preview: ListingPreview = parseListing(html, url)
  if (preview.bedrooms === null && !preview.name && !preview.coverPhoto) return json({ error: 'no_details' }, 422)

  const out = json(preview, 200, { 'Cache-Control': 'public, max-age=86400' })
  if (cache) await cache.put(cacheKey, out.clone())
  return out
}

async function readText(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return ''
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (size < maxBytes) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    size += value.byteLength
  }
  reader.cancel().catch(() => {})
  const all = new Uint8Array(size)
  let off = 0
  for (const c of chunks) {
    all.set(c.subarray(0, Math.min(c.byteLength, size - off)), off)
    off += c.byteLength
  }
  return new TextDecoder().decode(all)
}

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...extra },
  })
}
