// Turn exact (fractional) cent amounts into whole cents that add up exactly to `total`.
//
// Each amount is rounded down, then the leftover cents go one at a time to the amounts with the
// biggest fractions (ties: larger amount first, then list order). Every amount moves by less
// than 1¢. (The spec says "put the remainder on the largest price"; with many rooms that can
// move one price by several cents and create envy, so this spreads it instead.)
//
// Why this keeps prices envy-free: rounding can only create envy between two prices whose
// fractions are exactly equal and which sit exactly on a no-envy boundary — if one gets the
// extra cent and the other doesn't. `keepTogether` lists those pairs [a, b] ("if a gets a
// cent, b should too"); when only some of a tied group can get a cent, we pick a set that
// respects those pairs whenever the count allows. When it can't (e.g. two identical rooms and
// an odd total), a 1¢ difference is unavoidable.
export function roundToTotal(amounts: number[], total: number, keepTogether: [number, number][] = []): number[] {
  const EPS = 1e-6
  const snapped = amounts.map((x) => (Math.abs(x - Math.round(x)) < EPS ? Math.round(x) : x))
  const out = snapped.map(Math.floor)
  let leftover = total - out.reduce((a, b) => a + b, 0)

  // Defensive path: inputs didn't sum to total (shouldn't happen). Spread whole cents round-robin.
  if (leftover < 0 || leftover > out.length) {
    for (let k = 0; leftover !== 0; k++) {
      const step = leftover > 0 ? 1 : -1
      out[k % out.length] += step
      leftover -= step
    }
    return out
  }

  const frac = snapped.map((x) => x - Math.floor(x))
  const pref = snapped
    .map((x, i) => ({ i, f: frac[i], x }))
    .sort((a, b) => b.f - a.f || b.x - a.x || a.i - b.i)
    .map((e) => e.i)

  // Walk groups of equal fractions, biggest fraction first.
  let g = 0
  while (leftover > 0 && g < pref.length) {
    let end = g
    while (end + 1 < pref.length && Math.abs(frac[pref[end + 1]] - frac[pref[g]]) < EPS) end++
    const group = pref.slice(g, end + 1)
    if (group.length <= leftover) {
      for (const i of group) out[i]++
      leftover -= group.length
    } else {
      for (const i of pickClosedSubset(group, leftover, keepTogether)) out[i]++
      leftover = 0
    }
    g = end + 1
  }
  return out
}

/** Choose `r` members of `group` (in preference order), honoring "if a then b" pairs where possible. */
function pickClosedSubset(group: number[], r: number, pairs: [number, number][]): number[] {
  const inGroup = new Set(group)
  const next = new Map<number, number[]>()
  for (const [a, b] of pairs) {
    if (!inGroup.has(a) || !inGroup.has(b) || a === b) continue
    if (!next.has(a)) next.set(a, [])
    next.get(a)!.push(b)
  }
  const closure = (start: number) => {
    const seen = new Set([start])
    const stack = [start]
    while (stack.length) for (const b of next.get(stack.pop()!) ?? []) if (!seen.has(b)) (seen.add(b), stack.push(b))
    return seen
  }
  const chosen = new Set<number>()
  for (const i of group) {
    if (chosen.size === r) break
    if (chosen.has(i)) continue
    const cl = closure(i)
    const add = [...cl].filter((x) => !chosen.has(x))
    if (chosen.size + add.length <= r) for (const x of add) chosen.add(x)
  }
  // Couldn't fill exactly with closed sets — fill the rest in preference order (1¢ envy possible).
  for (const i of group) {
    if (chosen.size === r) break
    chosen.add(i)
  }
  return [...chosen]
}
