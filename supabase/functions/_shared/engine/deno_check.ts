// Proves the engine runs under Deno (the Supabase Edge Function runtime), with the LP library
// loaded through `npm:`. Run from the repo root:  npm run check:deno
import { FIXTURE_T1, FIXTURE_T2 } from './fixtures.ts'
import { solve } from './index.ts'

const dollars = (c: number) => `$${(c / 100).toFixed(2)}`
const checks = [
  { name: 'T1', fx: FIXTURE_T1, want: { alice: 120000, bob: 90000, cara: 90000 } as Record<string, number> },
  { name: 'T2', fx: FIXTURE_T2, want: { jenmike: 132500, sam: 56250, pat: 51250 } as Record<string, number> },
]
let ok = true
for (const { name, fx, want } of checks) {
  const out = solve(fx.input)
  const line = out.results
    .map((r) => `${r.partyId}→${r.spaceId} ${dollars(r.priceCents)} (keeps ${dollars(r.surplusCents)})`)
    .join(', ')
  const pass = out.results.every((r) => want[r.partyId] === r.priceCents)
  if (!pass) ok = false
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}: ${line}`)
}
console.log(ok ? 'Deno check passed.' : 'Deno check FAILED.')
if (!ok) throw new Error('Deno check failed')
