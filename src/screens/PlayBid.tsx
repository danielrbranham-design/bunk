// Pass-the-phone: hub (who's done) → "Hand the phone to X" → X's private numbers → "Hand it back".
import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { BidForm } from '../components/BidForm.tsx'
import { WaitingList } from '../components/WaitingList.tsx'
import { BottomBar, BunkMark, Button, Notice, Page } from '../components/ui.tsx'
import { revealNow, setPlay, usePlay } from '../lib/playStore.ts'
import { partyLabel, type TripParty } from '../lib/trip.ts'

type View = { kind: 'hub' } | { kind: 'handoff'; partyId: string } | { kind: 'bid'; partyId: string } | { kind: 'cover'; partyId: string }

export default function PlayBid() {
  const nav = useNavigate()
  const play = usePlay()
  const [view, setView] = useState<View>({ kind: 'hub' })
  const [error, setError] = useState('')
  const [revealing, setRevealing] = useState(false)

  // Every view change starts at the top of the page (so nobody sees the previous person's screen).
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view])

  if (play.phase === 'setup') return <Navigate to="/play/setup" replace />
  if (play.phase === 'revealed') return <Navigate to="/play/result" replace />

  const { trip } = play
  const isDone = (id: string) => Boolean(play.bids[id])
  const remaining = trip.parties.filter((p) => !isDone(p.id))
  const party = (id: string) => trip.parties.find((p) => p.id === id) as TripParty

  if (view.kind === 'handoff') {
    const p = party(view.partyId)
    const redo = isDone(p.id)
    return (
      <FullScreen>
        <p className="text-[17px] font-semibold text-pine-100">Hand the phone to</p>
        <h1 className="mt-1 text-[44px] leading-tight font-extrabold tracking-tight break-words">{partyLabel(p)}</h1>
        <p className="mt-4 text-[17px] text-pine-100">Only {partyLabel(p)} should look at the next screen.</p>
        {redo && <p className="mt-3 text-[16px] text-pine-100">You already entered numbers. For privacy they’re hidden — enter them again to change them.</p>}
        <div className="mt-auto flex w-full flex-col gap-3 pt-10">
          <button
            type="button"
            onClick={() => setView({ kind: 'bid', partyId: p.id })}
            className="min-h-14 w-full rounded-2xl bg-white text-[18px] font-bold text-pine-700 active:bg-pine-50"
          >
            I’m {p.displayName.trim() || partyLabel(p)} — start
          </button>
          <button type="button" onClick={() => setView({ kind: 'hub' })} className="min-h-12 w-full rounded-2xl text-[16px] font-semibold text-pine-100">
            Not {p.displayName.trim() || partyLabel(p)}? Go back
          </button>
        </div>
      </FullScreen>
    )
  }

  if (view.kind === 'bid') {
    const p = party(view.partyId)
    return (
      <Page>
        <BidForm
          trip={trip}
          party={p}
          onSubmit={(b) => {
            setPlay((s) => ({ ...s, bids: { ...s.bids, [p.id]: { ...b, submittedAt: new Date().toISOString() } } }))
            setView({ kind: 'cover', partyId: p.id })
          }}
        />
        <div className="mt-6 text-center">
          <Button variant="ghost" onClick={() => setView({ kind: 'hub' })}>
            Cancel — don’t save
          </Button>
        </div>
      </Page>
    )
  }

  if (view.kind === 'cover') {
    const p = party(view.partyId)
    return (
      <FullScreen>
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/15 text-[40px]" aria-hidden>
          ✓
        </div>
        <h1 className="mt-6 text-[34px] leading-tight font-extrabold tracking-tight">Thanks, {p.displayName.trim() || partyLabel(p)}!</h1>
        <p className="mt-3 text-[18px] text-pine-100">Your numbers are saved and hidden.</p>
        <div className="mt-auto w-full pt-10">
          <button
            type="button"
            onClick={() => setView({ kind: 'hub' })}
            className="min-h-14 w-full rounded-2xl bg-white text-[18px] font-bold text-pine-700 active:bg-pine-50"
          >
            Done — hand the phone back
          </button>
        </div>
      </FullScreen>
    )
  }

  // hub
  const next = remaining[0]
  return (
    <Page back={{ to: '/play/setup', label: 'Setup' }}>
      <h1 className="mt-2 text-[30px] leading-tight font-extrabold tracking-tight">{trip.name}</h1>
      <p className="mt-1 text-[17px] text-ink-soft">
        {remaining.length === 0
          ? 'Everyone’s in. Ready to reveal.'
          : `Pass the phone around. ${trip.parties.length - remaining.length} of ${trip.parties.length} done.`}
      </p>

      <div className="mt-5">
        <WaitingList
          parties={trip.parties}
          done={isDone}
          onPick={(p) => {
            if (isDone(p.id) && !confirm(`${partyLabel(p)} already entered numbers. Enter them again?`)) return
            setView({ kind: 'handoff', partyId: p.id })
          }}
        />
        <p className="mt-3 text-[14px] text-ink-soft">Tap a name to enter (or change) that person’s numbers.</p>
      </div>

      {error && (
        <div className="mt-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}

      <BottomBar>
        {next ? (
          <Button block onClick={() => setView({ kind: 'handoff', partyId: next.id })}>
            Next: hand the phone to {partyLabel(next)}
          </Button>
        ) : (
          <Button
            block
            disabled={revealing}
            onClick={async () => {
              setRevealing(true)
              const err = await revealNow()
              setRevealing(false)
              if (err) setError(err)
              else nav('/play/result')
            }}
          >
            {revealing ? 'Working it out…' : 'Reveal rooms & prices'}
          </Button>
        )}
      </BottomBar>
    </Page>
  )
}

function FullScreen({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-pine-600 text-white">
      <div className="mx-auto flex min-h-full w-full max-w-lg flex-col items-start px-6 pt-[max(env(safe-area-inset-top),28px)] pb-[max(env(safe-area-inset-bottom),24px)]">
        <div className="mb-10 flex items-center gap-2 text-[18px] font-extrabold opacity-90">
          <BunkMark size={24} /> Bunk
        </div>
        {children}
      </div>
    </div>
  )
}
