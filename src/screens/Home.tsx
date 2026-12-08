import { useNavigate } from 'react-router'
import { BunkMark, Button, Card } from '../components/ui.tsx'
import { hasTripInProgress, resetPlay, usePlay } from '../lib/playStore.ts'

export default function Home() {
  const nav = useNavigate()
  const play = usePlay()
  const inProgress = hasTripInProgress(play)
  const continueTo = play.phase === 'revealed' ? '/play/result' : play.phase === 'bidding' ? '/play/bid' : '/play/setup'

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pt-[max(env(safe-area-inset-top),24px)] pb-[max(env(safe-area-inset-bottom),24px)]">
      <div className="flex items-center gap-2.5 pt-4 text-[22px] font-extrabold tracking-tight text-pine-700">
        <BunkMark size={32} /> Bunk
      </div>

      <section className="pt-10 pb-8">
        <h1 className="text-[38px] leading-[1.05] font-extrabold tracking-tight text-ink">
          Fair room picks
          <br />
          for group trips.
        </h1>
        <p className="mt-4 text-[18px] leading-relaxed text-ink-soft">
          Everyone privately says what each room is worth to them. Bunk hands out rooms and prices so nobody would want to swap —
          and shows each person the proof.
        </p>
      </section>

      <div className="flex flex-col gap-3">
        {inProgress && (
          <Button block onClick={() => nav(continueTo)}>
            Continue “{play.trip.name.trim() || 'your trip'}”
          </Button>
        )}
        <Button
          block
          variant={inProgress ? 'secondary' : 'primary'}
          onClick={() => {
            if (inProgress && !confirm('Start a new trip? The one in progress on this phone will be cleared.')) return
            resetPlay()
            nav('/play/setup')
          }}
        >
          Start a trip
        </Button>
        <p className="text-center text-[14px] text-ink-soft">Prototype: everyone takes a turn on this one phone.</p>
      </div>

      <Card className="mt-10">
        <h2 className="text-[15px] font-bold tracking-wide text-ink-soft uppercase">How it works</h2>
        <ol className="mt-3 flex flex-col gap-4">
          {[
            ['Add the rooms and the people', 'Bedrooms, a couch, an air mattress — one space per person or couple.'],
            ['Everyone enters their numbers, privately', 'The most you’d pay for each room for the whole trip.'],
            ['Reveal', 'Rooms and prices that add up to the total, plus proof nobody would swap.'],
          ].map(([title, sub], i) => (
            <li key={title} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pine-600 text-[15px] font-bold text-white">
                {i + 1}
              </span>
              <div>
                <div className="text-[17px] font-semibold">{title}</div>
                <div className="text-[15px] text-ink-soft">{sub}</div>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}
