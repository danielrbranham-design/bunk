// Who has entered numbers (✓) and who hasn't. No amounts, ever. Reused by the M4 waiting room.
import { partyLabel, type TripParty } from '../lib/trip.ts'

export function WaitingList({
  parties,
  done,
  onPick,
}: {
  parties: TripParty[]
  done: (partyId: string) => boolean
  onPick?: (p: TripParty) => void
}) {
  return (
    <ul className="flex flex-col gap-2">
      {parties.map((p) => {
        const ok = done(p.id)
        const content = (
          <>
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[16px] font-bold ${
                ok ? 'bg-pine-600 text-white' : 'bg-sand-200 text-ink-soft'
              }`}
              aria-hidden
            >
              {ok ? '✓' : partyLabel(p).charAt(0).toUpperCase()}
            </span>
            <span className="flex-1 text-[17px] font-semibold">{partyLabel(p)}</span>
            <span className={`text-[15px] ${ok ? 'font-semibold text-pine-600' : 'text-ink-soft'}`}>{ok ? 'Done' : 'Not yet'}</span>
          </>
        )
        return (
          <li key={p.id}>
            {onPick ? (
              <button
                type="button"
                onClick={() => onPick(p)}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white px-3 text-left ring-1 ring-sand-200 active:bg-sand-50"
              >
                {content}
              </button>
            ) : (
              <div className="flex min-h-14 items-center gap-3 rounded-2xl bg-white px-3 ring-1 ring-sand-200">{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
