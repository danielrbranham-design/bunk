// M1 pass-the-phone state: one trip, kept in memory + localStorage on this phone.
import { useSyncExternalStore } from 'react'
import type { EngineOutput } from '../../supabase/functions/_shared/engine/index.ts'
import type { Fixture } from '../../supabase/functions/_shared/engine/fixtures.ts'
import { emptyTrip, toEngineInput, type PartyBid, type Trip } from './trip.ts'

export type Phase = 'setup' | 'bidding' | 'revealed'

export interface PlayState {
  trip: Trip
  phase: Phase
  bids: Record<string, PartyBid>
  result?: EngineOutput
  updatedAt: string
}

const KEY = 'bunk.play.v1'
const listeners = new Set<() => void>()
let state: PlayState = load()
let storageWarning = ''

function fresh(): PlayState {
  return { trip: emptyTrip(), phase: 'setup', bids: {}, updatedAt: new Date().toISOString() }
}

function load(): PlayState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as PlayState
  } catch {
    /* private mode or bad data — start fresh */
  }
  return fresh()
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    storageWarning = ''
  } catch {
    // Usually photos filling up the phone's storage for this site. Keep going without them.
    try {
      const noPhotos = { ...state, trip: { ...state.trip, spaces: state.trip.spaces.map((s) => ({ ...s, photo: undefined })) } }
      localStorage.setItem(KEY, JSON.stringify(noPhotos))
      storageWarning = "Photos are too big to keep if this page reloads. Everything else is saved."
    } catch {
      storageWarning = "This browser won't save the trip (private mode?). Keep this tab open until you're done."
    }
  }
}

export function setPlay(update: (s: PlayState) => PlayState) {
  state = { ...update(state), updatedAt: new Date().toISOString() }
  persist()
  listeners.forEach((l) => l())
}

export function getPlay(): PlayState {
  return state
}

export function getStorageWarning(): string {
  return storageWarning
}

export function usePlay(): PlayState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export function hasTripInProgress(s: PlayState): boolean {
  return s.trip.name.trim() !== '' || s.trip.spaces.length > 0 || s.trip.parties.length > 0
}

export function resetPlay() {
  setPlay(() => fresh())
}

/** Fill in a spec test trip with everyone's bids already entered (ready to reveal). */
export function loadFixture(fx: Fixture) {
  const now = new Date().toISOString()
  const bids: Record<string, PartyBid> = {}
  for (const b of fx.input.bids) {
    bids[b.partyId] ??= { wtp: {}, submittedAt: now }
    bids[b.partyId].wtp[b.spaceId] = b.wtpCents
  }
  for (const p of fx.input.parties) if (p.capCents !== undefined) bids[p.id].capCents = p.capCents
  setPlay(() => ({
    phase: 'bidding',
    bids,
    updatedAt: now,
    trip: {
      name: fx.tripName,
      totalCents: fx.input.total,
      mode: fx.input.mode,
      spaces: fx.input.spaces.map((s) => ({ id: s.id, capacity: s.capacity, ...fx.spaceInfo[s.id] })),
      parties: fx.input.parties.map((p) => ({ id: p.id, size: p.size, ...fx.partyInfo[p.id] })),
    },
  }))
}

/** Run the engine on this phone and move to the reveal. Returns an error message, or null. */
export async function revealNow(): Promise<string | null> {
  // The engine (with its LP solver) loads only when needed, so the first screen opens fast.
  let engine: typeof import('../../supabase/functions/_shared/engine/index.ts')
  try {
    engine = await import('../../supabase/functions/_shared/engine/index.ts')
  } catch {
    return 'Couldn’t load the price calculator. Check your connection and try again.'
  }
  const { solve, EngineError } = engine
  try {
    const result = solve(toEngineInput(state.trip, state.bids))
    setPlay((s) => ({ ...s, phase: 'revealed', result }))
    return null
  } catch (e) {
    if (e instanceof EngineError) return e.message
    return 'Something went wrong working out the prices. Please try again.'
  }
}
