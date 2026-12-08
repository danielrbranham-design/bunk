// Fairness engine tests — SPEC.md section 3.
// Expected numbers in T1, T2, T4, T5 are hand-checked in the spec.
// DO NOT change them to make a test pass without asking Daniel.
import { describe, expect, it } from 'vitest'
import {
  solve,
  EngineError,
  type EngineInput,
  type EngineOutput,
  type Party,
  type Space,
  type Bid,
} from '../supabase/functions/_shared/engine/index.ts'
import { FIXTURE_T1, FIXTURE_T2 } from '../supabase/functions/_shared/engine/fixtures.ts'

const $ = (dollars: number) => Math.round(dollars * 100) // dollars -> cents

function bidsFrom(table: Record<string, Record<string, number>>): Bid[] {
  const out: Bid[] = []
  for (const [partyId, row] of Object.entries(table))
    for (const [spaceId, dollars] of Object.entries(row)) out.push({ partyId, spaceId, wtpCents: $(dollars) })
  return out
}

function byParty(out: EngineOutput) {
  return Object.fromEntries(out.results.map((r) => [r.partyId, r]))
}

// ---------- spec inputs, written out here on purpose (not shared with the app) ----------

const T1: EngineInput = {
  total: $(3000),
  mode: 'fair_price',
  spaces: [
    { id: 'A', capacity: 1 },
    { id: 'B', capacity: 1 },
    { id: 'C', capacity: 1 },
  ],
  parties: [
    { id: 'alice', size: 1 },
    { id: 'bob', size: 1 },
    { id: 'cara', size: 1 },
  ],
  bids: bidsFrom({
    alice: { A: 1500, B: 1000, C: 500 },
    bob: { A: 1000, B: 1200, C: 800 },
    cara: { A: 900, B: 900, C: 1200 },
  }),
}

const T2: EngineInput = {
  total: $(2400),
  mode: 'fair_price',
  spaces: [
    { id: 'M', capacity: 2 },
    { id: 'B1', capacity: 1 },
    { id: 'B2', capacity: 1 },
  ],
  parties: [
    { id: 'jenmike', size: 2 },
    { id: 'sam', size: 1 },
    { id: 'pat', size: 1 },
  ],
  bids: bidsFrom({
    jenmike: { M: 1800 },
    sam: { M: 900, B1: 800, B2: 700 },
    pat: { M: 800, B1: 700, B2: 750 },
  }),
}

// ---------- helpers for property checks ----------

function allowed(p: Party, s: Space) {
  return p.size <= s.capacity
}

function assertNoEnvy(input: EngineInput, out: EngineOutput, toleranceCents: number) {
  const wtp = new Map(input.bids.map((b) => [`${b.partyId}|${b.spaceId}`, b.wtpCents]))
  const priceOfSpace = new Map(out.results.map((r) => [r.spaceId, r.priceCents]))
  for (const r of out.results) {
    const party = input.parties.find((p) => p.id === r.partyId)!
    const mine = wtp.get(`${r.partyId}|${r.spaceId}`)! - r.priceCents
    expect(r.surplusCents).toBe(mine)
    for (const s of input.spaces) {
      if (s.id === r.spaceId || !allowed(party, s)) continue
      const other = wtp.get(`${r.partyId}|${s.id}`)! - priceOfSpace.get(s.id)!
      expect(mine, `party ${r.partyId} envies ${s.id}`).toBeGreaterThanOrEqual(other - toleranceCents)
    }
  }
}

function sumPrices(out: EngineOutput) {
  return out.results.reduce((a, r) => a + r.priceCents, 0)
}

// ---------- T1 ----------

describe('T1 — basic three-way', () => {
  it('assigns Alice→A $1,200, Bob→B $900, Cara→C $900, everyone keeps $300', () => {
    const out = solve(T1)
    const r = byParty(out)
    expect(r.alice.spaceId).toBe('A')
    expect(r.alice.priceCents).toBe($(1200))
    expect(r.bob.spaceId).toBe('B')
    expect(r.bob.priceCents).toBe($(900))
    expect(r.cara.spaceId).toBe('C')
    expect(r.cara.priceCents).toBe($(900))
    for (const p of ['alice', 'bob', 'cara']) expect(r[p].surplusCents).toBe($(300))
    expect(sumPrices(out)).toBe(T1.total)
    assertNoEnvy(T1, out, 0)
    expect(out.flags).toEqual({ negativePrice: false, capConflicts: [], groupValuesBelowPrice: false })
  })

  it('proof lists every other allowed space with what you would keep there', () => {
    const r = byParty(solve(T1))
    expect(r.alice.proof).toEqual([
      { spaceId: 'B', priceCents: $(900), yourWtpCents: $(1000), wouldBeSurplusCents: $(100) },
      { spaceId: 'C', priceCents: $(900), yourWtpCents: $(500), wouldBeSurplusCents: $(-400) },
    ])
    expect(r.cara.proof.map((p) => p.spaceId)).toEqual(['A', 'B'])
  })
})

// ---------- T2 ----------

describe('T2 — couple + per-person weighting', () => {
  it('couple→M $1,325, Sam→B1 $562.50, Pat→B2 $512.50', () => {
    const out = solve(T2)
    const r = byParty(out)
    expect(r.jenmike.spaceId).toBe('M')
    expect(r.jenmike.priceCents).toBe($(1325))
    expect(r.sam.spaceId).toBe('B1')
    expect(r.sam.priceCents).toBe($(562.5))
    expect(r.pat.spaceId).toBe('B2')
    expect(r.pat.priceCents).toBe($(512.5))
    expect(sumPrices(out)).toBe($(2400))
  })

  it('surpluses: couple $475 (= 2 × $237.50), Sam $237.50, Pat $237.50', () => {
    const r = byParty(solve(T2))
    expect(r.jenmike.surplusCents).toBe($(475))
    expect(r.sam.surplusCents).toBe($(237.5))
    expect(r.pat.surplusCents).toBe($(237.5))
  })

  it('no envy: Sam would keep $187.50 in B2, Pat would keep $137.50 in B1', () => {
    const out = solve(T2)
    const r = byParty(out)
    expect(r.sam.proof.find((p) => p.spaceId === 'B2')!.wouldBeSurplusCents).toBe($(187.5))
    expect(r.pat.proof.find((p) => p.spaceId === 'B1')!.wouldBeSurplusCents).toBe($(137.5))
    // the couple can only take M, so their proof is empty
    expect(r.jenmike.proof).toEqual([])
    assertNoEnvy(T2, out, 0)
  })
})

// ---------- T3 ----------

// Small seeded PRNG so failures are reproducible.
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function randomInstance(rand: () => number): EngineInput {
  const n = 2 + Math.floor(rand() * 9) // 2..10
  const doubles = Math.floor(rand() * (n + 1)) // 0..n spaces fit a couple
  const couples = doubles === 0 ? 0 : Math.floor(rand() * (doubles + 1)) // never more couples than double spaces
  const spaces: Space[] = Array.from({ length: n }, (_, j) => ({ id: `s${j}`, capacity: (j < doubles ? 2 : 1) as 1 | 2 }))
  // shuffle so capacity-2 spaces are not always first
  for (let j = n - 1; j > 0; j--) {
    const k = Math.floor(rand() * (j + 1))
    ;[spaces[j], spaces[k]] = [spaces[k], spaces[j]]
  }
  const parties: Party[] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, size: (i < couples ? 2 : 1) as 1 | 2 }))
  const total = (100 + Math.floor(rand() * 9900)) * 100 // $100..$9,999
  const bids: Bid[] = []
  for (const p of parties)
    for (const s of spaces) {
      if (!allowed(p, s)) continue
      // whole dollars most of the time, odd cents sometimes
      const dollars = Math.floor(rand() * ((total / 100) * 0.6))
      const cents = rand() < 0.3 ? Math.floor(rand() * 100) : 0
      bids.push({ partyId: p.id, spaceId: s.id, wtpCents: dollars * 100 + cents })
    }
  return { total, spaces, parties, bids, mode: 'fair_price' }
}

function bruteForceBestWelfare(input: EngineInput): number {
  const n = input.parties.length
  const wtp = new Map(input.bids.map((b) => [`${b.partyId}|${b.spaceId}`, b.wtpCents]))
  let best = -Infinity
  const used = new Array(n).fill(false)
  const rec = (i: number, acc: number) => {
    if (i === n) {
      best = Math.max(best, acc)
      return
    }
    const p = input.parties[i]
    for (let j = 0; j < n; j++) {
      if (used[j] || !allowed(p, input.spaces[j])) continue
      used[j] = true
      rec(i + 1, acc + wtp.get(`${p.id}|${input.spaces[j].id}`)!)
      used[j] = false
    }
  }
  rec(0, 0)
  return best
}

describe('T3 — envy-free property test (200 random trips)', () => {
  it('prices sum exactly, nobody envies (1¢ tolerance), assignment is welfare-maximizing', () => {
    const rand = mulberry32(20261208)
    let bruteChecked = 0
    for (let k = 0; k < 200; k++) {
      const input = randomInstance(rand)
      const out = solve(input)
      const ctx = `instance #${k}: ${JSON.stringify(input)}`

      // one result per party, each space used once, every pair allowed
      expect(out.results.length, ctx).toBe(input.parties.length)
      expect(new Set(out.results.map((r) => r.spaceId)).size, ctx).toBe(input.spaces.length)
      for (const r of out.results) {
        const p = input.parties.find((x) => x.id === r.partyId)!
        const s = input.spaces.find((x) => x.id === r.spaceId)!
        expect(allowed(p, s), ctx).toBe(true)
        expect(Number.isInteger(r.priceCents), ctx).toBe(true)
      }

      expect(sumPrices(out), ctx).toBe(input.total)
      assertNoEnvy(input, out, 1)

      if (out.results.some((r) => r.priceCents < 0)) expect(out.flags.negativePrice, ctx).toBe(true)

      const wtp = new Map(input.bids.map((b) => [`${b.partyId}|${b.spaceId}`, b.wtpCents]))
      const welfare = out.results.reduce((a, r) => a + wtp.get(`${r.partyId}|${r.spaceId}`)!, 0)
      expect(out.flags.groupValuesBelowPrice, ctx).toBe(welfare < input.total)
      if (input.parties.length <= 7) {
        expect(welfare, ctx).toBe(bruteForceBestWelfare(input))
        bruteChecked++
      }
    }
    expect(bruteChecked).toBeGreaterThan(50) // make sure the brute-force check actually ran a lot
  })

  it('is deterministic: same input gives the same answer', () => {
    const rand = mulberry32(7)
    for (let k = 0; k < 20; k++) {
      const input = randomInstance(rand)
      expect(solve(input)).toEqual(solve(structuredClone(input)))
    }
  })
})

// ---------- T4 ----------

describe('T4 — budget cap conflict', () => {
  it('same answer as T1, capConflicts lists Alice ($1,200 vs $1,000 cap)', () => {
    const input: EngineInput = {
      ...T1,
      parties: T1.parties.map((p) => (p.id === 'alice' ? { ...p, capCents: $(1000) } : p)),
    }
    const out = solve(input)
    const plain = solve(T1)
    expect(out.results).toEqual(plain.results)
    expect(out.flags.capConflicts).toEqual([{ partyId: 'alice', priceCents: $(1200), capCents: $(1000) }])
  })

  it('a cap at or above the price is not a conflict', () => {
    const input: EngineInput = {
      ...T1,
      parties: T1.parties.map((p) => (p.id === 'bob' ? { ...p, capCents: $(900) } : p)),
    }
    expect(solve(input).flags.capConflicts).toEqual([])
  })
})

// ---------- T5 ----------

describe('T5 — equal_split', () => {
  it('T2 inputs: same rooms as T2, $600 per person (couple $1,200, Sam $600, Pat $600)', () => {
    const out = solve({ ...T2, mode: 'equal_split' })
    const r = byParty(out)
    expect(r.jenmike.spaceId).toBe('M')
    expect(r.sam.spaceId).toBe('B1')
    expect(r.pat.spaceId).toBe('B2')
    expect(r.jenmike.priceCents).toBe($(1200))
    expect(r.sam.priceCents).toBe($(600))
    expect(r.pat.priceCents).toBe($(600))
    expect(sumPrices(out)).toBe($(2400))
    expect(r.sam.surplusCents).toBe($(200))
  })

  it('splits odd totals to the exact cent', () => {
    const out = solve({ ...T1, total: 100000, mode: 'equal_split' }) // $1,000 / 3
    expect(sumPrices(out)).toBe(100000)
    for (const r of out.results) expect([33333, 33334]).toContain(r.priceCents)
  })
})

// ---------- T6 ----------

function expectEngineError(input: EngineInput, code: string) {
  let caught: unknown
  try {
    solve(input)
  } catch (e) {
    caught = e
  }
  expect(caught, `expected ${code}`).toBeInstanceOf(EngineError)
  expect((caught as EngineError).code).toBe(code)
  expect((caught as EngineError).message.length).toBeGreaterThan(10) // a readable sentence
}

describe('T6 — validation', () => {
  it('mismatched counts', () => {
    expectEngineError({ ...T1, spaces: T1.spaces.slice(0, 2), bids: T1.bids.filter((b) => b.spaceId !== 'C') }, 'COUNT_MISMATCH')
  })

  it('a couple with no space that fits a couple', () => {
    const spaces = T2.spaces.map((s) => ({ ...s, capacity: 1 as const }))
    expectEngineError({ ...T2, spaces }, 'NOT_ENOUGH_COUPLE_SPACES')
  })

  it('two couples but only one space that fits a couple', () => {
    const parties = T2.parties.map((p) => (p.id === 'sam' ? { ...p, size: 2 as const } : p))
    expectEngineError({ ...T2, parties }, 'NOT_ENOUGH_COUPLE_SPACES')
  })

  it('missing bid', () => {
    expectEngineError({ ...T1, bids: T1.bids.filter((b) => !(b.partyId === 'bob' && b.spaceId === 'C')) }, 'MISSING_BID')
  })

  it('bid on a space the party cannot take', () => {
    expectEngineError({ ...T2, bids: [...T2.bids, { partyId: 'jenmike', spaceId: 'B1', wtpCents: 100 }] }, 'BID_NOT_ALLOWED')
  })

  it('duplicate bid', () => {
    expectEngineError({ ...T1, bids: [...T1.bids, T1.bids[0]] }, 'DUPLICATE_BID')
  })

  it('unknown party or space in a bid', () => {
    expectEngineError({ ...T1, bids: [...T1.bids, { partyId: 'zed', spaceId: 'A', wtpCents: 1 }] }, 'UNKNOWN_PARTY')
    expectEngineError({ ...T1, bids: [...T1.bids, { partyId: 'alice', spaceId: 'Z', wtpCents: 1 }] }, 'UNKNOWN_SPACE')
  })

  it('bad amounts', () => {
    expectEngineError({ ...T1, total: 0 }, 'INVALID_TOTAL')
    expectEngineError({ ...T1, total: 12.5 }, 'INVALID_TOTAL')
    expectEngineError({ ...T1, bids: T1.bids.map((b, i) => (i === 0 ? { ...b, wtpCents: -5 } : b)) }, 'INVALID_AMOUNT')
    expectEngineError({ ...T1, bids: T1.bids.map((b, i) => (i === 0 ? { ...b, wtpCents: Number.NaN } : b)) }, 'INVALID_AMOUNT')
    expectEngineError({ ...T1, parties: T1.parties.map((p, i) => (i === 0 ? { ...p, capCents: -1 } : p)) }, 'INVALID_AMOUNT')
  })

  it('empty trip, duplicate ids, bad sizes, bad mode', () => {
    expectEngineError({ ...T1, spaces: [], parties: [], bids: [] }, 'EMPTY_TRIP')
    expectEngineError({ ...T1, spaces: [T1.spaces[0], T1.spaces[0], T1.spaces[2]] }, 'DUPLICATE_ID')
    expectEngineError({ ...T1, parties: T1.parties.map((p, i) => (i === 0 ? { ...p, size: 3 as never } : p)) }, 'INVALID_SIZE')
    expectEngineError({ ...T1, spaces: T1.spaces.map((s, i) => (i === 0 ? { ...s, capacity: 0 as never } : s)) }, 'INVALID_SIZE')
    expectEngineError({ ...T1, mode: 'auction' as never }, 'INVALID_MODE')
  })

  it('too many parties (n > 20)', () => {
    const n = 21
    const spaces = Array.from({ length: n }, (_, j) => ({ id: `s${j}`, capacity: 1 as const }))
    const parties = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, size: 1 as const }))
    const bids = parties.flatMap((p) => spaces.map((s) => ({ partyId: p.id, spaceId: s.id, wtpCents: 100 })))
    expectEngineError({ total: 10000, mode: 'fair_price', spaces, parties, bids }, 'TOO_MANY_PARTIES')
  })
})

// ---------- edge behavior from the spec's flags ----------

describe('flags', () => {
  it('groupValuesBelowPrice when the group values the rooms at less than the total', () => {
    const input: EngineInput = { ...T1, total: $(4000) } // winning bids add to $3,900
    const out = solve(input)
    expect(out.flags.groupValuesBelowPrice).toBe(true)
    expect(sumPrices(out)).toBe($(4000))
    assertNoEnvy(input, out, 1)
  })

  it('negativePrice when no fair answer exists without paying someone to take a space', () => {
    // A is wanted a lot, B is worthless to both, total is tiny
    const input: EngineInput = {
      total: $(100),
      mode: 'fair_price',
      spaces: [
        { id: 'A', capacity: 1 },
        { id: 'B', capacity: 1 },
      ],
      parties: [
        { id: 'x', size: 1 },
        { id: 'y', size: 1 },
      ],
      bids: bidsFrom({ x: { A: 1000, B: 0 }, y: { A: 800, B: 0 } }),
    }
    const out = solve(input)
    expect(out.flags.negativePrice).toBe(true)
    expect(sumPrices(out)).toBe($(100))
    expect(out.results.some((r) => r.priceCents < 0)).toBe(true)
    assertNoEnvy(input, out, 1)
  })
})

// ---------- the app's "Load T1 / Load T2" buttons must match the spec ----------

describe('app fixtures match the spec tests', () => {
  it('Load T1 / Load T2 produce the spec inputs', () => {
    expect(FIXTURE_T1.input).toEqual(T1)
    expect(FIXTURE_T2.input).toEqual(T2)
  })
})
