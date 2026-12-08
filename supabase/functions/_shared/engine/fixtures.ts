// The spec's T1 and T2 trips, with display names, for the app's "Load T1 / Load T2" buttons.
// tests/engine.test.ts checks these inputs are exactly the spec's.
import type { EngineInput } from './types.ts'

export interface Fixture {
  tripName: string
  input: EngineInput
  spaceInfo: Record<string, { name: string; note: string }>
  partyInfo: Record<string, { displayName: string; partnerName?: string }>
}

export const FIXTURE_T1: Fixture = {
  tripName: 'Test trip T1',
  input: {
    total: 300000,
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
    bids: [
      { partyId: 'alice', spaceId: 'A', wtpCents: 150000 },
      { partyId: 'alice', spaceId: 'B', wtpCents: 100000 },
      { partyId: 'alice', spaceId: 'C', wtpCents: 50000 },
      { partyId: 'bob', spaceId: 'A', wtpCents: 100000 },
      { partyId: 'bob', spaceId: 'B', wtpCents: 120000 },
      { partyId: 'bob', spaceId: 'C', wtpCents: 80000 },
      { partyId: 'cara', spaceId: 'A', wtpCents: 90000 },
      { partyId: 'cara', spaceId: 'B', wtpCents: 90000 },
      { partyId: 'cara', spaceId: 'C', wtpCents: 120000 },
    ],
  },
  spaceInfo: {
    A: { name: 'Room A', note: 'King bed, own bathroom' },
    B: { name: 'Room B', note: 'Queen bed' },
    C: { name: 'Room C', note: 'Bunk room' },
  },
  partyInfo: {
    alice: { displayName: 'Alice' },
    bob: { displayName: 'Bob' },
    cara: { displayName: 'Cara' },
  },
}

export const FIXTURE_T2: Fixture = {
  tripName: 'Test trip T2',
  input: {
    total: 240000,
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
    bids: [
      { partyId: 'jenmike', spaceId: 'M', wtpCents: 180000 },
      { partyId: 'sam', spaceId: 'M', wtpCents: 90000 },
      { partyId: 'sam', spaceId: 'B1', wtpCents: 80000 },
      { partyId: 'sam', spaceId: 'B2', wtpCents: 70000 },
      { partyId: 'pat', spaceId: 'M', wtpCents: 80000 },
      { partyId: 'pat', spaceId: 'B1', wtpCents: 70000 },
      { partyId: 'pat', spaceId: 'B2', wtpCents: 75000 },
    ],
  },
  spaceInfo: {
    M: { name: 'Main suite', note: 'Fits a couple' },
    B1: { name: 'Bunk room 1', note: '' },
    B2: { name: 'Bunk room 2', note: '' },
  },
  partyInfo: {
    jenmike: { displayName: 'Jen', partnerName: 'Mike' },
    sam: { displayName: 'Sam' },
    pat: { displayName: 'Pat' },
  },
}
