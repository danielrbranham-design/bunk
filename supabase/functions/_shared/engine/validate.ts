// Input checks. Throws EngineError with a plain-English message and a code the UI can map.
import { EngineError } from './errors.ts'
import type { EngineInput } from './types.ts'

export const MAX_PARTIES = 20
/** $10,000,000 — far above any real trip, keeps the math exact. */
export const MAX_CENTS = 1_000_000_000

const isCents = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= MAX_CENTS

/** Returns wtp[i][j] (null = party i can't take space j). */
export function validate(input: EngineInput): (number | null)[][] {
  const { total, spaces, parties, bids, mode } = input

  if (mode !== 'fair_price' && mode !== 'equal_split')
    throw new EngineError('INVALID_MODE', `Unknown mode "${String(mode)}". Use fair prices or even split.`, { mode })

  if (!isCents(total) || total <= 0)
    throw new EngineError('INVALID_TOTAL', 'The total price must be a whole number of cents above $0.', { total })

  if (!Array.isArray(spaces) || !Array.isArray(parties) || !Array.isArray(bids) || parties.length === 0 || spaces.length === 0)
    throw new EngineError('EMPTY_TRIP', 'Add at least one space and one person before working out prices.')

  if (parties.length > MAX_PARTIES || spaces.length > MAX_PARTIES)
    throw new EngineError('TOO_MANY_PARTIES', `Bunk handles up to ${MAX_PARTIES} parties and ${MAX_PARTIES} spaces per trip.`, {
      parties: parties.length,
      spaces: spaces.length,
    })

  const seen = new Set<string>()
  for (const s of spaces) {
    if (seen.has(`s:${s.id}`)) throw new EngineError('DUPLICATE_ID', `Space id "${s.id}" is used twice.`, { spaceId: s.id })
    seen.add(`s:${s.id}`)
    if (s.capacity !== 1 && s.capacity !== 2)
      throw new EngineError('INVALID_SIZE', `Space "${s.id}" must hold 1 person or a couple.`, { spaceId: s.id })
  }
  for (const p of parties) {
    if (seen.has(`p:${p.id}`)) throw new EngineError('DUPLICATE_ID', `Party id "${p.id}" is used twice.`, { partyId: p.id })
    seen.add(`p:${p.id}`)
    if (p.size !== 1 && p.size !== 2)
      throw new EngineError('INVALID_SIZE', `Party "${p.id}" must be one person or a couple.`, { partyId: p.id })
  }

  if (parties.length !== spaces.length) {
    const more = parties.length > spaces.length
    throw new EngineError(
      'COUNT_MISMATCH',
      more
        ? `You have ${parties.length} parties and ${spaces.length} spaces — add a couch or air mattress?`
        : `You have ${parties.length} parties and ${spaces.length} spaces — remove a space or add a person.`,
      { parties: parties.length, spaces: spaces.length },
    )
  }

  // Solos can take any space, so a valid assignment exists exactly when couples ≤ couple-sized spaces.
  const couples = parties.filter((p) => p.size === 2).length
  const doubles = spaces.filter((s) => s.capacity === 2).length
  if (couples > doubles)
    throw new EngineError(
      'NOT_ENOUGH_COUPLE_SPACES',
      `You have ${couples} couple${couples === 1 ? '' : 's'} but only ${doubles} space${doubles === 1 ? '' : 's'} that fit${doubles === 1 ? 's' : ''} a couple.`,
      { couples, doubles },
    )

  for (const p of parties)
    if (p.capCents !== undefined && !isCents(p.capCents))
      throw new EngineError('INVALID_AMOUNT', `The budget cap for "${p.id}" isn't a valid amount.`, { partyId: p.id })

  const partyIndex = new Map(parties.map((p, i) => [p.id, i]))
  const spaceIndex = new Map(spaces.map((s, j) => [s.id, j]))
  const n = parties.length
  const wtp: (number | null)[][] = Array.from({ length: n }, () => new Array<number | null>(n).fill(null))
  const have: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false))

  for (const b of bids) {
    const i = partyIndex.get(b.partyId)
    if (i === undefined) throw new EngineError('UNKNOWN_PARTY', `A bid names a party that isn't on this trip.`, { partyId: b.partyId })
    const j = spaceIndex.get(b.spaceId)
    if (j === undefined) throw new EngineError('UNKNOWN_SPACE', `A bid names a space that isn't on this trip.`, { spaceId: b.spaceId })
    if (parties[i].size > spaces[j].capacity)
      throw new EngineError('BID_NOT_ALLOWED', `"${b.partyId}" is a couple and can't take "${b.spaceId}", which fits one person.`, {
        partyId: b.partyId,
        spaceId: b.spaceId,
      })
    if (!isCents(b.wtpCents))
      throw new EngineError('INVALID_AMOUNT', `A bid isn't a valid amount (whole cents, $0 to $10,000,000).`, {
        partyId: b.partyId,
        spaceId: b.spaceId,
      })
    if (have[i][j])
      throw new EngineError('DUPLICATE_BID', `"${b.partyId}" has two bids for "${b.spaceId}".`, { partyId: b.partyId, spaceId: b.spaceId })
    have[i][j] = true
    wtp[i][j] = b.wtpCents
  }

  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (parties[i].size <= spaces[j].capacity && !have[i][j])
        throw new EngineError('MISSING_BID', `"${parties[i].id}" hasn't entered an amount for "${spaces[j].id}".`, {
          partyId: parties[i].id,
          spaceId: spaces[j].id,
        })

  return wtp
}
