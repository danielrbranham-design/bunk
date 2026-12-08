// Step 2 — envy-free, maximin (per person) prices via a linear program.
import solver, { type SolveResult } from 'javascript-lp-solver'

const WHOLE_CENT_TIMEOUT_MS = 1500

export interface PriceProblem {
  /** wtp[i][j] in cents, null if party i can't take space j */
  wtp: (number | null)[][]
  /** sigma[i] = space index assigned to party i */
  sigma: number[]
  sizes: number[]
  total: number
}

/**
 * maximize t
 *   Σ p_j = total
 *   wtp[i][σi] − p[σi] ≥ wtp[i][k] − p[k]   for every allowed k ≠ σi   (no envy)
 *   wtp[i][σi] − p[σi] ≥ size_i · t                                    (maximin, per person)
 *   p_j ≥ 0  (only when allowNegative is false)
 * Returns exact (fractional) prices per space and the best t, or null if infeasible.
 *
 * wholeCents: instead, look for whole-cent prices with zero envy whose per-person surplus is
 * within `slackCents` of the best t (a quick feasibility search, used only to remove 1¢ rounding envy).
 */
export function lpPrices(
  prob: PriceProblem,
  allowNegative: boolean,
  wholeCents?: { bestT: number; slackCents: number },
): { prices: number[]; t: number } | null {
  const { wtp, sigma, sizes, total } = prob
  const n = sigma.length
  const constraints: Record<string, { max?: number; min?: number; equal?: number }> = { sum: { equal: total } }
  const variables: Record<string, Record<string, number>> = {}
  const unrestricted: Record<string, boolean> = { t: true }

  for (let j = 0; j < n; j++) {
    variables[`p${j}`] = { sum: 1, any: 0 }
    if (allowNegative) unrestricted[`p${j}`] = true
  }
  if (!wholeCents) variables.t = { t: 1 }

  for (let i = 0; i < n; i++) {
    const own = sigma[i]
    const wOwn = wtp[i][own] as number
    // maximin: p_own + size·t ≤ wOwn   (whole-cent search: p_own ≤ wOwn − size·(bestT − slack))
    const m = `m${i}`
    constraints[m] = { max: wholeCents ? wOwn - sizes[i] * (wholeCents.bestT - wholeCents.slackCents) : wOwn }
    variables[`p${own}`][m] = 1
    if (!wholeCents) variables.t[m] = sizes[i]
    // no envy: p_own − p_k ≤ wOwn − w_k
    for (let k = 0; k < n; k++) {
      const wk = wtp[i][k]
      if (k === own || wk === null) continue
      const e = `e${i}_${k}`
      constraints[e] = { max: wOwn - wk }
      variables[`p${own}`][e] = 1
      variables[`p${k}`][e] = -1
    }
  }

  // wholeCents: same problem, but prices must be whole cents (used only to remove 1¢ rounding envy).
  const ints: Record<string, boolean> = {}
  if (wholeCents) for (let j = 0; j < n; j++) ints[`p${j}`] = true
  const started = Date.now()
  const res = solver.Solve({
    optimize: wholeCents ? 'any' : 't', // whole-cent search just needs any answer
    opType: 'max',
    constraints,
    variables,
    unrestricted,
    ...(wholeCents ? { ints, options: { timeout: WHOLE_CENT_TIMEOUT_MS } } : {}),
  }) as SolveResult
  if (!res.feasible || res.bounded === false) return null
  // A search that ran out of time may not be the best answer: ignore it (keeps results repeatable).
  if (wholeCents && Date.now() - started >= WHOLE_CENT_TIMEOUT_MS * 0.9) return null

  const prices = Array.from({ length: n }, (_, j) => {
    const v = res[`p${j}`]
    const x = typeof v === 'number' ? v : 0
    return wholeCents ? Math.round(x) : x
  })

  // Don't trust floating point blindly: check the answer actually satisfies the constraints.
  const tol = wholeCents ? 0 : 1e-4 // cents
  const sum = prices.reduce((a, b) => a + b, 0)
  if (Math.abs(sum - total) > tol * n) return null
  for (let i = 0; i < n; i++) {
    const own = sigma[i]
    const mine = (wtp[i][own] as number) - prices[own]
    for (let k = 0; k < n; k++) {
      const wk = wtp[i][k]
      if (k === own || wk === null) continue
      if (wk - prices[k] > mine + tol) return null
    }
    if (!allowNegative && prices[own] < -tol) return null
  }
  return { prices, t: wholeCents ? wholeCents.bestT : (res.result as number) }
}
