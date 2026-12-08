// Bunk fairness engine. Pure TypeScript, no I/O.
// Used by the web app (M1) and the `solve` Edge Function (M4).
import type { EngineInput, EngineOutput } from './types.ts'

export * from './types.ts'
export { EngineError, type EngineErrorCode } from './errors.ts'

export function solve(_input: EngineInput): EngineOutput {
  throw new Error('not implemented yet')
}
