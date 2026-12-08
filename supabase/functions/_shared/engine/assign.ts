// Step 1 — assignment that maximizes total bids, with a deterministic tie-break.
import { hungarianMin } from './hungarian.ts'

/** Cost for a forbidden pair. Far above any possible sum of bids (≤ 20 × $10M = 2e10 cents). */
const FORBIDDEN = 1e13

/**
 * wtp[i][j] = party i's bid for space j in cents, or null if party i can't take space j.
 * Returns sigma[i] = space index for party i.
 *
 * Tie-break: among all welfare-maximizing assignments, party 0 gets the earliest space it can,
 * then party 1, and so on (party creation order, then space sort order).
 * Exact integer comparison, so no rounding surprises. n ≤ 20, so n² Hungarian runs is instant.
 */
export function assignMaxWelfare(wtp: (number | null)[][]): { sigma: number[]; welfare: number } | null {
  const n = wtp.length
  const fixedSpaceOf = new Array<number>(n).fill(-1) // party -> fixed space
  const fixedPartyOf = new Array<number>(n).fill(-1) // space -> fixed party

  const best = (): { sigma: number[]; welfare: number } | null => {
    const cost = wtp.map((row, i) =>
      row.map((w, j) => {
        if (w === null) return FORBIDDEN
        if (fixedSpaceOf[i] !== -1 && fixedSpaceOf[i] !== j) return FORBIDDEN
        if (fixedPartyOf[j] !== -1 && fixedPartyOf[j] !== i) return FORBIDDEN
        return -w
      }),
    )
    const sigma = hungarianMin(cost)
    let welfare = 0
    for (let i = 0; i < n; i++) {
      if (cost[i][sigma[i]] >= FORBIDDEN) return null
      welfare += wtp[i][sigma[i]] as number
    }
    return { sigma, welfare }
  }

  const first = best()
  if (!first) return null
  const target = first.welfare

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (wtp[i][j] === null || fixedPartyOf[j] !== -1) continue
      fixedSpaceOf[i] = j
      fixedPartyOf[j] = i
      const r = best()
      if (r && r.welfare === target) break // keep this fix, move to the next party
      fixedSpaceOf[i] = -1
      fixedPartyOf[j] = -1
    }
  }

  return { sigma: fixedSpaceOf.slice(), welfare: target }
}
