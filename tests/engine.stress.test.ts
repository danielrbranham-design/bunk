// Extra engine checks beyond the spec's T1–T6: bigger trips (up to 20 parties) and
// round-number bids with lots of ties, which is where whole-cent rounding gets tricky.
import { describe, expect, it } from 'vitest'
import { solve, type Bid, type EngineInput, type Party, type Space } from '../supabase/functions/_shared/engine/index.ts'

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function maxEnvyCents(input: EngineInput, out: ReturnType<typeof solve>): number {
  const wtp = new Map(input.bids.map((b) => [`${b.partyId}|${b.spaceId}`, b.wtpCents]))
  const price = new Map(out.results.map((r) => [r.spaceId, r.priceCents]))
  let worst = 0
  for (const r of out.results) {
    const p = input.parties.find((x) => x.id === r.partyId)!
    for (const s of input.spaces) {
      if (s.id === r.spaceId || p.size > s.capacity) continue
      worst = Math.max(worst, wtp.get(`${r.partyId}|${s.id}`)! - price.get(s.id)! - r.surplusCents)
    }
  }
  return worst
}

describe('stress — 1,000 random trips, 2 to 20 parties', () => {
  it('prices always sum exactly and envy never exceeds 1¢; ties usually get exactly 0¢', () => {
    const rand = mulberry32(99)
    let tieTrips = 0
    let tieTripsWithEnvy = 0
    for (let k = 0; k < 1000; k++) {
      const n = 2 + Math.floor(rand() * 19)
      const doubles = Math.floor(rand() * (n + 1))
      const spaces: Space[] = Array.from({ length: n }, (_, j) => ({ id: `s${j}`, capacity: (rand() < doubles / n ? 2 : 1) as 1 | 2 }))
      const nd = spaces.filter((s) => s.capacity === 2).length
      const couples = Math.floor(rand() * (nd + 1))
      const parties: Party[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, size: (i < couples ? 2 : 1) as 1 | 2 }))
      const total = (100 + Math.floor(rand() * 20000)) * 100
      const roundNumbers = rand() < 0.4 // people bidding $500 / $1,000 / $1,500 style
      const bids: Bid[] = parties.flatMap((p) =>
        spaces
          .filter((s) => p.size <= s.capacity)
          .map((s) => ({
            partyId: p.id,
            spaceId: s.id,
            wtpCents: roundNumbers
              ? 100 * (1 + Math.floor(rand() * 4)) * Math.floor(total / 100 / n)
              : Math.floor(rand() * total * 0.5),
          })),
      )
      const input: EngineInput = { total, spaces, parties, bids, mode: 'fair_price' }
      const out = solve(input)
      expect(out.results.reduce((a, r) => a + r.priceCents, 0)).toBe(total)
      const envy = maxEnvyCents(input, out)
      expect(envy).toBeLessThanOrEqual(1)
      if (!roundNumbers) expect(envy).toBe(0) // random amounts: rounding is always clean
      if (roundNumbers) {
        tieTrips++
        if (envy > 0) tieTripsWithEnvy++
      }
    }
    // Only trips where whole cents make a perfect answer impossible keep a 1¢ difference.
    expect(tieTripsWithEnvy / tieTrips).toBeLessThan(0.1)
  })

  it('two identical rooms, identical bids, odd total: prices differ by exactly 1¢ (unavoidable)', () => {
    const input: EngineInput = {
      total: 100001,
      mode: 'fair_price',
      spaces: [
        { id: 'A', capacity: 1 },
        { id: 'B', capacity: 1 },
      ],
      parties: [
        { id: 'x', size: 1 },
        { id: 'y', size: 1 },
      ],
      bids: [
        { partyId: 'x', spaceId: 'A', wtpCents: 60000 },
        { partyId: 'x', spaceId: 'B', wtpCents: 60000 },
        { partyId: 'y', spaceId: 'A', wtpCents: 60000 },
        { partyId: 'y', spaceId: 'B', wtpCents: 60000 },
      ],
    }
    const out = solve(input)
    expect(out.results.map((r) => r.priceCents).sort()).toEqual([50000, 50001])
  })
})
