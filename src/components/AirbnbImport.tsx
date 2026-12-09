// "Paste your Airbnb link" → trip name, cover photo and Bedroom 1…N.
// The link is read by /api/preview (Cloudflare Pages Function). Where that isn't available
// (GitHub Pages prototype) or Airbnb says no, it falls back to "How many bedrooms?".
import { useState } from 'react'
import { extractUrl, isAirbnbUrl, type ListingPreview } from '../lib/listing.ts'
import { makeBedrooms, type Trip, type TripSpace } from '../lib/trip.ts'
import { Button, Card } from './ui.tsx'

type Status =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'found'; preview: ListingPreview; added: number | null }
  | { kind: 'manual'; reason: string }

export function AirbnbImport({ trip, onApply }: { trip: Trip; onApply: (patch: Partial<Trip>) => void }) {
  const [text, setText] = useState(trip.listingUrl ?? '')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [count, setCount] = useState(3)

  const addBedrooms = (n: number): number | null => {
    if (trip.spaces.length > 0 && !confirm(`Replace your ${trip.spaces.length} space${trip.spaces.length === 1 ? '' : 's'} with ${n === 0 ? 'a studio' : `Bedroom 1–${n}`}?`))
      return null
    const spaces: TripSpace[] = makeBedrooms(n)
    onApply({ spaces })
    return spaces.length
  }

  const read = async () => {
    const url = extractUrl(text)
    if (!url || !isAirbnbUrl(url)) {
      setStatus({ kind: 'manual', reason: 'That doesn’t look like an Airbnb link. Paste the link from the Airbnb app’s Share button — or just tell us the bedrooms.' })
      return
    }
    setStatus({ kind: 'loading' })
    let preview: ListingPreview | null = null
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/preview?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(12000) })
      if (res.ok && (res.headers.get('content-type') ?? '').includes('application/json')) preview = (await res.json()) as ListingPreview
    } catch {
      preview = null
    }
    if (!preview) {
      onApply({ listingUrl: url })
      setStatus({ kind: 'manual', reason: 'Couldn’t read that listing from here. How many bedrooms does it have?' })
      return
    }
    const patch: Partial<Trip> = { listingUrl: preview.url }
    if (!trip.name.trim() && (preview.name || preview.place)) patch.name = preview.name ?? `${preview.place} trip`
    if (preview.coverPhoto) patch.coverPhoto = preview.coverPhoto
    onApply(patch)
    if (preview.bedrooms === null) {
      setStatus({ kind: 'manual', reason: 'Got the listing, but not its bedroom count. How many bedrooms?' })
      return
    }
    setStatus({ kind: 'found', preview, added: addBedrooms(preview.bedrooms) })
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-[18px] font-bold">Start from your Airbnb link</h2>
        <p className="text-[15px] text-ink-soft">Fills in the name, cover photo and one space per bedroom.</p>
      </div>
      <div className="flex gap-2">
        <label htmlFor="airbnb-link" className="sr-only">
          Airbnb link
        </label>
        <input
          id="airbnb-link"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="airbnb.com/rooms/…"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          className="min-h-12 min-w-0 flex-1 rounded-xl bg-sand-50 px-3.5 text-[17px] ring-1 ring-sand-300 outline-none placeholder:text-ink-soft/60 focus:bg-white focus:ring-2 focus:ring-pine-500"
        />
        <Button onClick={read} disabled={!text.trim() || status.kind === 'loading'}>
          {status.kind === 'loading' ? 'Reading…' : 'Fill in'}
        </Button>
      </div>

      {status.kind === 'found' && (
        <div className="flex gap-3 rounded-2xl bg-pine-50 p-3 ring-1 ring-pine-100" role="status">
          {status.preview.coverPhoto && (
            <img src={status.preview.coverPhoto} alt="" referrerPolicy="no-referrer" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
          )}
          <div className="min-w-0 text-[15px] leading-snug text-pine-700">
            <div className="truncate font-semibold">{status.preview.name ?? status.preview.place ?? 'Listing found'}</div>
            <div>
              {[
                status.preview.bedrooms === 0 ? 'Studio' : `${status.preview.bedrooms} bedroom${status.preview.bedrooms === 1 ? '' : 's'}`,
                status.preview.beds !== null && `${status.preview.beds} beds`,
                status.preview.baths !== null && `${status.preview.baths} baths`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
            {status.added !== null && <div className="mt-1">Added {status.added} space{status.added === 1 ? '' : 's'} below — rename them, and add a couch if you need one.</div>}
          </div>
        </div>
      )}

      {status.kind === 'manual' && (
        <div className="flex flex-col gap-3 rounded-2xl bg-amber-soft p-3 ring-1 ring-amber-ink/15" role="status">
          <p className="text-[15px] leading-snug text-amber-ink">{status.reason}</p>
          <div className="flex items-center gap-3">
            <Button variant="secondary" aria-label="One fewer bedroom" onClick={() => setCount((c) => Math.max(1, c - 1))} className="w-12 px-0 text-[22px]">
              −
            </Button>
            <span className="tabular w-10 text-center text-[24px] font-bold" aria-live="polite">
              {count}
            </span>
            <Button variant="secondary" aria-label="One more bedroom" onClick={() => setCount((c) => Math.min(20, c + 1))} className="w-12 px-0 text-[22px]">
              +
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                const added = addBedrooms(count)
                if (added !== null) setStatus({ kind: 'idle' })
              }}
            >
              Add {count} bedroom{count === 1 ? '' : 's'}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
