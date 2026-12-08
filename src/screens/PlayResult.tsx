import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { FlagNotices, RevealCards, ShareCard } from '../components/Results.tsx'
import { Button, Page } from '../components/ui.tsx'
import { money } from '../lib/money.ts'
import { resetPlay, setPlay, usePlay } from '../lib/playStore.ts'
import { copyText, groupChatText, shareText } from '../lib/share.ts'
import { peopleCount } from '../lib/trip.ts'

// Show the drumroll + card animation once per reveal, not on every visit.
const seenReveals = new Set<string>()

export default function PlayResult() {
  const nav = useNavigate()
  const play = usePlay()
  const key = play.updatedAt
  const [stage, setStage] = useState<'drumroll' | 'cards'>(() => (seenReveals.has(key) ? 'cards' : 'drumroll'))
  const [animate] = useState(() => !seenReveals.has(key))
  const [toast, setToast] = useState('')

  useEffect(() => {
    seenReveals.add(key)
    if (stage !== 'drumroll') return
    const t = setTimeout(() => setStage('cards'), 1300)
    return () => clearTimeout(t)
  }, [key, stage])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2200)
    return () => clearTimeout(t)
  }, [toast])

  if (play.phase !== 'revealed' || !play.result) return <Navigate to={play.phase === 'setup' ? '/play/setup' : '/play/bid'} replace />
  const { trip, result } = play

  if (stage === 'drumroll') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-pine-600 px-6 text-center text-white">
        <div className="text-[15px] font-bold tracking-widest text-pine-100 uppercase">{trip.name}</div>
        <div className="mt-3 text-[30px] font-extrabold tracking-tight">Working out fair prices</div>
        <div className="mt-4 flex gap-2 text-[34px] leading-none" aria-hidden>
          <span className="dot">•</span>
          <span className="dot" style={{ animationDelay: '0.15s' }}>
            •
          </span>
          <span className="dot" style={{ animationDelay: '0.3s' }}>
            •
          </span>
        </div>
      </div>
    )
  }

  const text = groupChatText(trip, result)

  return (
    <Page back={{ to: '/', label: 'Home' }}>
      <h1 className="mt-2 text-[30px] leading-tight font-extrabold tracking-tight">{trip.name}</h1>
      <p className="tabular mt-1 text-[17px] text-ink-soft">
        {peopleCount(trip)} people · {money(trip.totalCents ?? 0)} total · {trip.mode === 'fair_price' ? 'fair prices' : 'even split'}
      </p>

      <div className="mt-4">
        <FlagNotices trip={trip} result={result} />
      </div>

      <p className="mt-4 mb-2 text-[15px] font-semibold text-ink-soft">Tap your name to see the proof.</p>
      <RevealCards trip={trip} result={result} animate={animate} />

      <section className="mt-10">
        <h2 className="mb-3 text-[20px] font-bold">Share with the group</h2>
        <ShareCard trip={trip} result={result} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            onClick={async () => setToast((await copyText(text)) ? 'Copied — paste it in the group chat' : 'Couldn’t copy on this browser')}
          >
            Copy text
          </Button>
          <Button
            variant="secondary"
            onClick={async () => {
              const r = await shareText(text, trip.name)
              if (r === 'copied') setToast('Copied — paste it in the group chat')
            }}
          >
            Share…
          </Button>
        </div>
        <pre className="mt-3 rounded-2xl bg-white p-3 font-sans text-[14px] leading-relaxed whitespace-pre-wrap text-ink-soft ring-1 ring-sand-200">{text}</pre>
      </section>

      <section className="mt-10 flex flex-col gap-2">
        <Button
          variant="secondary"
          block
          onClick={() => {
            setPlay((s) => ({ ...s, phase: 'bidding', result: undefined }))
            nav('/play/bid')
          }}
        >
          Change someone’s numbers
        </Button>
        <Button
          variant="ghost"
          block
          onClick={() => {
            if (!confirm('Start a new trip? This one will be cleared from this phone.')) return
            resetPlay()
            nav('/play/setup')
          }}
        >
          Start a new trip
        </Button>
      </section>

      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-[max(env(safe-area-inset-bottom),20px)] z-40 mx-auto w-fit rounded-full bg-ink px-5 py-3 text-[15px] font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </Page>
  )
}
