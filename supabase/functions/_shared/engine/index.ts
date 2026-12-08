// Bunk fairness engine. Pure TypeScript, no I/O.
// Used by the web app (M1) and the `solve` Edge Function (M4). See SPEC.md section 3.
import { assignMaxWelfare } from './assign.ts'
import { EngineError } from './errors.ts'
import { lpPrices } from './prices.ts'
import { roundToTotal } from './rounding.ts'
import type { CapConflict, EngineInput, EngineOutput, PartyResult } from './types.ts'
import { validate } from './validate.ts'

export * from './types.ts'
export { EngineError, type EngineErrorCode } from './errors.ts'
export { MAX_CENTS, MAX_PARTIES } from './validate.ts'

export function solve(input: EngineInput): EngineOutput {
  const wtp = validate(input)
  const { total, spaces, parties, mode } = input
  const n = parties.length
  const sizes = parties.map((p) => p.size)

  // Step 1 — rooms
  const assigned = assignMaxWelfare(wtp)
  if (!assigned) throw new EngineError('SOLVER_FAILED', 'Could not find a way to give everyone a space.')
  const { sigma, welfare } = assigned

  // Step 2 — prices
  let negativePrice = false
  let priceOfParty: number[]
  let priceOfSpace: number[] | null = null

  if (mode === 'fair_price') {
    // Try with every price ≥ $0; if no fair answer exists that way, allow a negative price.
    const lp = lpPrices({ wtp, sigma, sizes, total }, false) ?? lpPrices({ wtp, sigma, sizes, total }, true)
    if (!lp) throw new EngineError('SOLVER_FAILED', 'The price calculation failed. Please try again or adjust the numbers.')
    // Pairs sitting exactly on a no-envy boundary: if party i's own space gets an extra cent,
    // space k must get one too, or i would envy k by 1¢.
    const exact = lp.prices
    const tight: [number, number][] = []
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const wk = wtp[i][k]
        const own = sigma[i]
        if (k === own || wk === null) continue
        if (Math.abs(exact[own] - exact[k] - ((wtp[i][own] as number) - wk)) < 1e-6) tight.push([own, k])
      }
    let rounded = roundToTotal(exact, total, tight)
    // Rare (round-number bids with ties): rounding left someone 1¢ better off elsewhere.
    // Search directly for whole-cent prices with zero envy; keep the rounded ones if none exist.
    if (hasEnvy(wtp, sigma, rounded)) {
      const allowNegative = exact.some((p) => p < 0)
      // Stay within 1¢ per person of the fairest split; if whole cents make that impossible, within $1.
      for (const slackCents of [1, 100]) {
        const whole = lpPrices({ wtp, sigma, sizes, total }, allowNegative, { bestT: lp.t, slackCents })?.prices
        if (whole && whole.reduce((a, b) => a + b, 0) === total && !hasEnvy(wtp, sigma, whole)) {
          rounded = whole
          break
        }
      }
    }
    priceOfSpace = rounded
    priceOfParty = sigma.map((j) => rounded[j])
    // Report what people actually see (rounding can't hide a real negative price, but be exact).
    negativePrice = rounded.some((p) => p < 0)
  } else {
    const people = sizes.reduce((a, b) => a + b, 0)
    priceOfParty = roundToTotal(
      sizes.map((s) => (total * s) / people),
      total,
    )
  }

  const results: PartyResult[] = parties.map((p, i) => {
    const own = sigma[i]
    const price = priceOfParty[i]
    const proof = []
    for (let k = 0; k < n; k++) {
      const wk = wtp[i][k]
      if (k === own || wk === null) continue
      // In even-split mode you'd pay your same share anywhere.
      const priceThere = priceOfSpace ? priceOfSpace[k] : price
      proof.push({ spaceId: spaces[k].id, priceCents: priceThere, yourWtpCents: wk, wouldBeSurplusCents: wk - priceThere })
    }
    return {
      partyId: p.id,
      spaceId: spaces[own].id,
      priceCents: price,
      surplusCents: (wtp[i][own] as number) - price,
      proof,
    }
  })

  const capConflicts: CapConflict[] = []
  parties.forEach((p, i) => {
    if (p.capCents !== undefined && priceOfParty[i] > p.capCents)
      capConflicts.push({ partyId: p.id, priceCents: priceOfParty[i], capCents: p.capCents })
  })

  return {
    results,
    flags: { negativePrice, capConflicts, groupValuesBelowPrice: welfare < total },
  }
}

function hasEnvy(wtp: (number | null)[][], sigma: number[], prices: number[]): boolean {
  for (let i = 0; i < sigma.length; i++) {
    const mine = (wtp[i][sigma[i]] as number) - prices[sigma[i]]
    for (let k = 0; k < sigma.length; k++) {
      const wk = wtp[i][k]
      if (k !== sigma[i] && wk !== null && wk - prices[k] > mine) return true
    }
  }
  return false
}
