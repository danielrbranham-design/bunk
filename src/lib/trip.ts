// Trip model shared by every screen. M1 keeps it on the phone; M2+ loads the same shape from Supabase.
import type { EngineInput, Mode } from '../../supabase/functions/_shared/engine/index.ts'
import { MAX_PARTIES } from '../../supabase/functions/_shared/engine/validate.ts'

export type { Mode }

export interface TripSpace {
  id: string
  name: string
  note: string
  capacity: 1 | 2
  /** M1: compressed data URL kept on this phone. M2+: public Storage URL. */
  photo?: string
}

export interface TripParty {
  id: string
  displayName: string
  partnerName?: string
  size: 1 | 2
}

export interface Trip {
  name: string
  totalCents: number | null
  mode: Mode
  spaces: TripSpace[]
  parties: TripParty[]
  /** Listing cover photo URL (from the Airbnb link preview), shown on the share card. */
  coverPhoto?: string
  /** The Airbnb link the trip was filled in from. */
  listingUrl?: string
}

export interface PartyBid {
  /** spaceId → cents */
  wtp: Record<string, number>
  capCents?: number
  submittedAt: string
}

export const MAX_SPACES = MAX_PARTIES

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function emptyTrip(): Trip {
  return { name: '', totalCents: null, mode: 'fair_price', spaces: [], parties: [] }
}

/** "Bedroom 1" … "Bedroom n" (fits a couple by default — most real bedrooms do). 0 = a studio. */
export function makeBedrooms(n: number): TripSpace[] {
  if (n <= 0) return [{ id: newId(), name: 'Studio', note: '', capacity: 2 }]
  return Array.from({ length: Math.min(n, MAX_SPACES) }, (_, i) => ({ id: newId(), name: `Bedroom ${i + 1}`, note: '', capacity: 2 as const }))
}

export function partyLabel(p: TripParty): string {
  const a = p.displayName.trim() || 'Someone'
  return p.size === 2 ? `${a} & ${p.partnerName?.trim() || 'partner'}` : a
}

export function canTake(p: TripParty, s: TripSpace): boolean {
  return p.size <= s.capacity
}

export function peopleCount(trip: Trip): number {
  return trip.parties.reduce((a, p) => a + p.size, 0)
}

/** What this party would pay if everyone paid the same per person. */
export function evenShareCents(trip: Trip, p: TripParty): number {
  const people = peopleCount(trip)
  if (!trip.totalCents || people === 0) return 0
  return Math.round((trip.totalCents * p.size) / people)
}

/** "3 parties · 3 spaces" and whether they match. */
export function countStatus(trip: Trip): { text: string; ok: boolean; hint?: string } {
  const P = trip.parties.length
  const S = trip.spaces.length
  const text = `${P} ${P === 1 ? 'party' : 'parties'} · ${S} ${S === 1 ? 'space' : 'spaces'}`
  if (P === S && P > 0) return { text, ok: true }
  if (P > S) return { text, ok: false, hint: `You have ${P} parties and ${S} spaces — add a couch or air mattress?` }
  if (S > P) return { text, ok: false, hint: `You have ${P} parties and ${S} spaces — remove a space or add a person.` }
  return { text, ok: false, hint: 'Add your spaces and your people.' }
}

/** Everything that blocks "Start bidding". Empty list = ready. */
export function setupProblems(trip: Trip): string[] {
  const out: string[] = []
  if (!trip.name.trim()) out.push('Give the trip a name.')
  if (!trip.totalCents || trip.totalCents <= 0) out.push('Enter the total price for the whole stay.')
  if (trip.parties.length < 2) out.push('Add at least 2 people (or couples).')
  const count = countStatus(trip)
  if (!count.ok && count.hint && trip.parties.length >= 2) out.push(count.hint)
  if (trip.spaces.some((s) => !s.name.trim())) out.push('Every space needs a name.')
  if (trip.parties.some((p) => !p.displayName.trim() || (p.size === 2 && !p.partnerName?.trim())))
    out.push('Every person needs a name (couples need both names).')
  const names = trip.parties.map((p) => partyLabel(p).toLowerCase())
  if (new Set(names).size !== names.length) out.push('Two people have the same name — add a last initial.')
  const couples = trip.parties.filter((p) => p.size === 2).length
  const doubles = trip.spaces.filter((s) => s.capacity === 2).length
  if (couples > doubles)
    out.push(
      `You have ${couples} couple${couples === 1 ? '' : 's'} but only ${doubles} space${doubles === 1 ? '' : 's'} that fit${doubles === 1 ? 's' : ''} a couple — turn on "Fits a couple" for more spaces.`,
    )
  return out
}

export function toEngineInput(trip: Trip, bids: Record<string, PartyBid>): EngineInput {
  return {
    total: trip.totalCents ?? 0,
    mode: trip.mode,
    spaces: trip.spaces.map((s) => ({ id: s.id, capacity: s.capacity })),
    parties: trip.parties.map((p) => {
      const cap = bids[p.id]?.capCents
      return cap === undefined ? { id: p.id, size: p.size } : { id: p.id, size: p.size, capCents: cap }
    }),
    bids: trip.parties.flatMap((p) =>
      trip.spaces
        .filter((s) => canTake(p, s))
        .map((s) => ({ partyId: p.id, spaceId: s.id, wtpCents: bids[p.id]?.wtp[s.id] ?? Number.NaN })),
    ),
  }
}
