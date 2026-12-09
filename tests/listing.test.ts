// Airbnb link-preview reader. Sample pages mimic Airbnb's published preview tags
// (real pages can't be fetched from the test environment).
import { describe, expect, it } from 'vitest'
import { extractUrl, isAirbnbUrl, parseCounts, parseListing } from '../src/lib/listing.ts'
import { handlePreview } from '../functions/api/preview.ts'

const PAGE = `<!doctype html><html><head>
<title>Family Getaway Near AMI | Pool, Game Rm &amp; Fire Pit - Houses for Rent in Bradenton, Florida, United States - Airbnb</title>
<meta property="og:title" content="Home in Bradenton · ★4.95 · 3 bedrooms · 6 beds · 2 baths">
<meta property="og:description" content="Family Getaway Near AMI | Pool, Game Rm &amp; Fire Pit">
<meta property="og:image" content="https://a0.muscache.com/im/pictures/cover.jpg?im_w=1200">
</head><body></body></html>`

const STUDIO = `<html><head>
<meta content="Rental unit in Lisbon · ★4.8 · Studio · 1 bed · 1 bath" property="og:title" />
<meta content='https://a0.muscache.com/im/pictures/studio.jpg' property='og:image' />
<title>Sunny Alfama Studio - Airbnb</title></head></html>`

describe('extractUrl', () => {
  it('finds the link inside pasted share text', () => {
    expect(extractUrl('Check out this place on Airbnb! https://www.airbnb.com/rooms/123?s=67&unique_share_id=x')).toBe(
      'https://www.airbnb.com/rooms/123?s=67&unique_share_id=x',
    )
    expect(extractUrl('look (https://airbnb.com/h/casa-solena).')).toBe('https://airbnb.com/h/casa-solena')
    expect(extractUrl('airbnb.com/rooms/42')).toBe('https://airbnb.com/rooms/42')
    expect(extractUrl('no link here')).toBeNull()
  })
})

describe('isAirbnbUrl — only Airbnb, never anything else', () => {
  it.each([
    ['https://www.airbnb.com/rooms/1', true],
    ['https://airbnb.com/h/casa', true],
    ['https://www.airbnb.co.uk/rooms/1', true],
    ['https://fr.airbnb.ca/rooms/1', true],
    ['https://www.airbnb.com.au/rooms/1', true],
    ['https://abnb.me/abc', true],
    ['http://www.airbnb.com/rooms/1', false], // https only
    ['https://airbnb.com.evil.net/rooms/1', false],
    ['https://notairbnb.com/rooms/1', false],
    ['https://www.vrbo.com/123', false],
    ['https://169.254.169.254/latest', false],
    ['not a url', false],
  ])('%s → %s', (url, ok) => expect(isAirbnbUrl(url)).toBe(ok))
})

describe('parseCounts', () => {
  it('reads bedrooms, beds and baths', () => {
    expect(parseCounts('Home in Bradenton · ★4.95 · 3 bedrooms · 6 beds · 2 baths')).toEqual({ bedrooms: 3, beds: 6, baths: 2 })
    expect(parseCounts('1 bedroom · 1 bed · 1.5 baths')).toEqual({ bedrooms: 1, beds: 1, baths: 1.5 })
    expect(parseCounts('Studio · 2 beds · 1 shared bath')).toEqual({ bedrooms: 0, beds: 2, baths: 1 })
    expect(parseCounts('Nothing useful')).toEqual({ bedrooms: null, beds: null, baths: null })
  })
})

describe('parseListing', () => {
  it('reads name, place, counts and cover photo', () => {
    expect(parseListing(PAGE, 'https://www.airbnb.com/rooms/1')).toEqual({
      url: 'https://www.airbnb.com/rooms/1',
      name: 'Family Getaway Near AMI | Pool, Game Rm & Fire Pit',
      place: 'Bradenton',
      bedrooms: 3,
      beds: 6,
      baths: 2,
      coverPhoto: 'https://a0.muscache.com/im/pictures/cover.jpg?im_w=1200',
    })
  })

  it('handles a studio, reversed attributes and single quotes', () => {
    const p = parseListing(STUDIO, 'https://www.airbnb.com/rooms/2')
    expect(p.name).toBe('Sunny Alfama Studio')
    expect(p.place).toBe('Lisbon')
    expect(p.bedrooms).toBe(0)
    expect(p.beds).toBe(1)
    expect(p.coverPhoto).toBe('https://a0.muscache.com/im/pictures/studio.jpg')
  })

  it('returns nulls (not junk) for a page without preview info', () => {
    const p = parseListing('<html><head><title>Airbnb</title></head></html>', 'https://www.airbnb.com/')
    expect(p).toMatchObject({ name: null, bedrooms: null, beds: null, baths: null, coverPhoto: null })
  })
})

// ---------- the server function, with a fake network ----------

type Route = { status?: number; body?: string; location?: string }
function fakeFetch(routes: Record<string, Route>) {
  const seen: string[] = []
  const f = async (url: string) => {
    seen.push(url)
    const r = routes[url]
    if (!r) throw new Error('unexpected fetch ' + url)
    return new Response(r.body ?? '', { status: r.status ?? 200, headers: r.location ? { location: r.location } : {} })
  }
  return { f, seen }
}
const call = (pasted: string, routes: Record<string, Route>) => {
  const { f, seen } = fakeFetch(routes)
  return { res: handlePreview(new Request('https://bunk.test/api/preview?url=' + encodeURIComponent(pasted)), f), seen }
}

describe('GET /api/preview', () => {
  it('returns the listing details as JSON', async () => {
    const { res } = call('Look! https://www.airbnb.com/rooms/1?s=1', { 'https://www.airbnb.com/rooms/1?s=1': { body: PAGE } })
    const r = await res
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ bedrooms: 3, beds: 6, name: 'Family Getaway Near AMI | Pool, Game Rm & Fire Pit' })
  })

  it('follows Airbnb share-link redirects', async () => {
    const { res, seen } = call('https://abnb.me/xyz', {
      'https://abnb.me/xyz': { status: 302, location: 'https://www.airbnb.com/rooms/9' },
      'https://www.airbnb.com/rooms/9': { body: PAGE },
    })
    expect((await res).status).toBe(200)
    expect(seen).toEqual(['https://abnb.me/xyz', 'https://www.airbnb.com/rooms/9'])
  })

  it('refuses links that are not Airbnb, without fetching anything', async () => {
    const { res, seen } = call('https://example.com/rooms/1', {})
    const r = await res
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ error: 'not_airbnb' })
    expect(seen).toEqual([])
  })

  it('refuses a redirect that leaves Airbnb', async () => {
    const { res, seen } = call('https://abnb.me/evil', { 'https://abnb.me/evil': { status: 302, location: 'https://evil.example/' } })
    expect((await res).status).toBe(400)
    expect(seen).toEqual(['https://abnb.me/evil'])
  })

  it('reports blocked or broken pages plainly', async () => {
    expect((await call('https://www.airbnb.com/rooms/5', { 'https://www.airbnb.com/rooms/5': { status: 403 } }).res).status).toBe(502)
    const none = await call('https://www.airbnb.com/rooms/6', { 'https://www.airbnb.com/rooms/6': { body: '<html></html>' } }).res
    expect(none.status).toBe(422)
    expect(await none.json()).toEqual({ error: 'no_details' })
  })
})
