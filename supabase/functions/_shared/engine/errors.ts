export type EngineErrorCode =
  | 'EMPTY_TRIP'
  | 'TOO_MANY_PARTIES'
  | 'COUNT_MISMATCH'
  | 'NOT_ENOUGH_COUPLE_SPACES'
  | 'DUPLICATE_ID'
  | 'INVALID_SIZE'
  | 'INVALID_MODE'
  | 'INVALID_TOTAL'
  | 'INVALID_AMOUNT'
  | 'UNKNOWN_PARTY'
  | 'UNKNOWN_SPACE'
  | 'BID_NOT_ALLOWED'
  | 'DUPLICATE_BID'
  | 'MISSING_BID'
  | 'SOLVER_FAILED'

/** A problem with the input (or, rarely, the solver). `message` is a plain-English sentence. */
export class EngineError extends Error {
  readonly code: EngineErrorCode
  readonly details: Record<string, unknown>

  constructor(code: EngineErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'EngineError'
    this.code = code
    this.details = details
  }
}
