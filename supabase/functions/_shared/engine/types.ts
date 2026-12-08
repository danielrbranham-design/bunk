// Fairness engine types. All money is integer cents.

export type Mode = 'fair_price' | 'equal_split'

export interface Space {
  id: string
  /** 1 = one person, 2 = fits a couple */
  capacity: 1 | 2
}

export interface Party {
  id: string
  /** 1 = solo, 2 = couple (bids as one) */
  size: 1 | 2
  /** Optional most this party can pay in total. Only reported on, never used to set prices (v1). */
  capCents?: number
}

export interface Bid {
  partyId: string
  spaceId: string
  /** Most this party would pay for this space for the whole trip. */
  wtpCents: number
}

export interface EngineInput {
  /** Whole-stay price in cents. */
  total: number
  /** In sort order (used for tie-breaks). */
  spaces: Space[]
  /** In creation order (used for tie-breaks). */
  parties: Party[]
  bids: Bid[]
  mode: Mode
}

export interface ProofRow {
  spaceId: string
  priceCents: number
  yourWtpCents: number
  wouldBeSurplusCents: number
}

export interface PartyResult {
  partyId: string
  spaceId: string
  priceCents: number
  /** wtp for your space − your price */
  surplusCents: number
  /** Every other space you could take, at its price. */
  proof: ProofRow[]
}

export interface CapConflict {
  partyId: string
  priceCents: number
  capCents: number
}

export interface EngineFlags {
  /** Someone is paid to take a space (no fair answer exists with all prices ≥ $0). */
  negativePrice: boolean
  /** Parties whose price is above their budget cap. */
  capConflicts: CapConflict[]
  /** The winning bids add up to less than the total price. */
  groupValuesBelowPrice: boolean
}

export interface EngineOutput {
  /** One per party, in party order. */
  results: PartyResult[]
  flags: EngineFlags
}
