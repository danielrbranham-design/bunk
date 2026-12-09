// Reading an Airbnb listing link: ONLY the link-preview info Airbnb publishes for chat apps
// (Open Graph tags + page title): name, place, bedroom/bed/bath counts, cover photo.
// Shared by the server function (functions/api/preview.ts) and the tests. No DOM, no Node APIs.

export interface ListingPreview {
  url: string
  name: string | null
  place: string | null
  bedrooms: number | null // 0 = studio
  beds: number | null
  baths: number | null
  coverPhoto: string | null
}

/** Pull the first http(s) URL out of whatever was pasted ("Check out this place! https://…"). */
export function extractUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/i)
  if (m) return m[0].replace(/[).,!?]+$/, '')
  const bare = text.trim().match(/^(?:www\.)?(?:[a-z0-9-]+\.)*(?:airbnb\.[a-z.]{2,7}|abnb\.me)\/\S*/i)
  return bare ? 'https://' + bare[0] : null
}

/** Only Airbnb's own sites and share-link domains. Anything else is refused (no open proxy). */
export function isAirbnbHost(host: string): boolean {
  const h = host.toLowerCase()
  if (h === 'abnb.me' || h.endsWith('.abnb.me') || h === 'airbnb.app.link') return true
  // airbnb.com, www.airbnb.com, airbnb.co.uk, fr.airbnb.ca, www.airbnb.com.au …
  return /^(?:[a-z0-9-]+\.)?airbnb\.(?:[a-z]{2,3})(?:\.[a-z]{2})?$/.test(h)
}

export function isAirbnbUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && isAirbnbHost(u.hostname)
  } catch {
    return false
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', '#39': "'" }

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (all, code: string) => {
    const c = code.toLowerCase()
    if (c.startsWith('#x')) return String.fromCodePoint(parseInt(c.slice(2), 16))
    if (c.startsWith('#')) return String.fromCodePoint(parseInt(c.slice(1), 10))
    return ENTITIES[c] ?? all
  })
}

/** <meta property="og:title" content="…"> in either attribute order, single or double quotes. */
export function metaContent(html: string, key: string): string | null {
  const k = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re1 = new RegExp(`<meta[^>]+(?:property|name)\\s*=\\s*["']${k}["'][^>]*?content\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i')
  const re2 = new RegExp(`<meta[^>]+content\\s*=\\s*("([^"]*)"|'([^']*)')[^>]*?(?:property|name)\\s*=\\s*["']${k}["']`, 'i')
  const m = html.match(re1) ?? html.match(re2)
  if (!m) return null
  const v = decodeEntities((m[2] ?? m[3] ?? '').trim())
  return v || null
}

function pageTitle(html: string): string | null {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const v = m ? decodeEntities(m[1].replace(/\s+/g, ' ').trim()) : ''
  return v || null
}

const COUNT_TEXT = /\b\d+(?:\.\d+)?\s+(?:bedrooms?|beds?|(?:private |shared |half-)?baths?|bathrooms?|guests?)\b/i

/** Counts from text like "Home in Lake Placid · ★4.93 · 3 bedrooms · 6 beds · 2 baths". */
export function parseCounts(text: string): { bedrooms: number | null; beds: number | null; baths: number | null } {
  const bedrooms = text.match(/(\d+)\s+bedrooms?\b/i)
  const studio = /\bstudio\b/i.test(text)
  const beds = text.match(/(\d+)\s+beds?\b/i)
  const baths = text.match(/(\d+(?:\.\d+)?)\s+(?:private |shared |half-)?(?:baths?|bathrooms?)\b/i)
  return {
    bedrooms: bedrooms ? Number(bedrooms[1]) : studio ? 0 : null,
    beds: beds ? Number(beds[1]) : null,
    baths: baths ? Number(baths[1]) : null,
  }
}

/** "Home in Lake Placid" → "Lake Placid"; "… Houses for Rent in Bradenton, Florida, United States" → "Bradenton, Florida". */
function parsePlace(texts: string[]): string | null {
  for (const t of texts) {
    const first = t.split(' · ')[0]
    const m = first.match(/^(?:[A-Za-z][\w' -]{0,40}?)\s+in\s+(.+)$/) ?? t.match(/for Rent in ([^-–|]+)/i)
    if (m) {
      const parts = m[1].trim().split(/\s*,\s*/)
      return (parts.length > 2 ? parts.slice(0, 2) : parts).join(', ')
    }
  }
  return null
}

function cleanName(t: string): string | null {
  let s = t.replace(/\s*[-–|]\s*Airbnb\s*$/i, '').trim()
  s = s.split(/\s+[-–]\s+(?=[^-–]*(?:for Rent|Rentals?|in [A-Z]))/)[0].trim() // drop "- Houses for Rent in …"
  if (!s || COUNT_TEXT.test(s) || s.includes(' · ') || /^Airbnb\b/i.test(s)) return null
  return s.length > 70 ? s.slice(0, 67).trimEnd() + '…' : s
}

export function parseListing(html: string, url: string): ListingPreview {
  const ogTitle = metaContent(html, 'og:title')
  const ogDesc = metaContent(html, 'og:description')
  const twTitle = metaContent(html, 'twitter:title')
  const title = pageTitle(html)
  const texts = [ogTitle, twTitle, ogDesc, title].filter((x): x is string => Boolean(x))

  let counts = { bedrooms: null as number | null, beds: null as number | null, baths: null as number | null }
  for (const t of texts) {
    const c = parseCounts(t)
    counts = {
      bedrooms: counts.bedrooms ?? c.bedrooms,
      beds: counts.beds ?? c.beds,
      baths: counts.baths ?? c.baths,
    }
  }

  let name: string | null = null
  for (const t of [title, ogTitle, twTitle, ogDesc]) {
    if (t && (name = cleanName(t))) break
  }

  let coverPhoto = metaContent(html, 'og:image') ?? metaContent(html, 'og:image:secure_url') ?? metaContent(html, 'twitter:image')
  if (coverPhoto) {
    try {
      const u = new URL(coverPhoto, url)
      coverPhoto = u.protocol === 'https:' ? u.toString() : null
    } catch {
      coverPhoto = null
    }
  }

  return { url, name, place: parsePlace(texts), ...counts, coverPhoto }
}
