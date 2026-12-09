import { useNavigate } from 'react-router'
import { FIXTURE_T1, FIXTURE_T2 } from '../../supabase/functions/_shared/engine/fixtures.ts'
import { AirbnbImport } from '../components/AirbnbImport.tsx'
import { PeopleEditor, SpacesEditor } from '../components/SetupEditors.tsx'
import { BottomBar, Button, Card, MoneyField, Notice, Page, Segmented, TextField } from '../components/ui.tsx'
import { getStorageWarning, loadFixture, setPlay, usePlay } from '../lib/playStore.ts'
import { countStatus, peopleCount, setupProblems, type Mode, type Trip } from '../lib/trip.ts'
import { money } from '../lib/money.ts'

export default function PlaySetup() {
  const nav = useNavigate()
  const play = usePlay()
  const { trip } = play
  const set = (patch: Partial<Trip>) => setPlay((s) => ({ ...s, trip: { ...s.trip, ...patch } }))
  const problems = setupProblems(trip)
  const count = countStatus(trip)
  const people = peopleCount(trip)
  const warning = getStorageWarning()

  // Bidding already started on this phone: editing would invalidate everyone's numbers.
  if (play.phase !== 'setup') {
    return (
      <Page back={{ to: '/', label: 'Home' }}>
        <h1 className="mt-4 text-[28px] font-extrabold tracking-tight">{trip.name}</h1>
        <Notice tone="warn">
          <p className="font-semibold">Bidding has started.</p>
          <p className="mt-1">Changing the rooms or people clears everyone’s numbers, and they’ll need to enter them again.</p>
        </Notice>
        <div className="mt-4 flex flex-col gap-3">
          <Button block onClick={() => nav(play.phase === 'revealed' ? '/play/result' : '/play/bid')}>
            {play.phase === 'revealed' ? 'Back to the results' : 'Back to bidding'}
          </Button>
          <Button
            block
            variant="danger"
            onClick={() => {
              if (!confirm('Clear everyone’s numbers and edit the setup?')) return
              setPlay((s) => ({ ...s, phase: 'setup', bids: {}, result: undefined }))
            }}
          >
            Edit setup (clears numbers)
          </Button>
        </div>
      </Page>
    )
  }

  return (
    <Page back={{ to: '/', label: 'Home' }}>
      <h1 className="mt-2 text-[30px] font-extrabold tracking-tight">Set up the trip</h1>

      <Card className="mt-4 flex flex-col gap-2 bg-pine-50 ring-pine-100">
        <p className="text-[15px] font-semibold text-pine-700">Just looking? Load a test trip with everyone’s numbers filled in:</p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              loadFixture(FIXTURE_T1)
              nav('/play/bid')
            }}
          >
            Load T1
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              loadFixture(FIXTURE_T2)
              nav('/play/bid')
            }}
          >
            Load T2
          </Button>
        </div>
      </Card>

      {warning && (
        <div className="mt-4">
          <Notice tone="warn">{warning}</Notice>
        </div>
      )}

      <div className="mt-6">
        <AirbnbImport trip={trip} onApply={set} />
      </div>

      <section className="mt-6 flex flex-col gap-4">
        <TextField label="Trip name" value={trip.name} onChange={(v) => set({ name: v })} placeholder="Lake House, July" />
        <MoneyField
          label="Total price for the whole stay"
          cents={trip.totalCents}
          onChange={(c) => set({ totalCents: c })}
          placeholder="3,000"
          hint={trip.totalCents && people > 0 ? `Even split would be ${money(Math.round(trip.totalCents / people))} per person.` : undefined}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-[14px] font-semibold text-ink-soft">How should prices work?</span>
          <Segmented<Mode>
            label="Pricing mode"
            value={trip.mode}
            onChange={(m) => set({ mode: m })}
            options={[
              { value: 'fair_price', title: 'Fair prices', sub: 'Better rooms cost more. Nobody would swap.' },
              { value: 'equal_split', title: 'Even split', sub: 'Everyone pays the same. Bunk picks rooms.' },
            ]}
          />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-1 text-[20px] font-bold">Spaces</h2>
        <p className="mb-3 text-[15px] text-ink-soft">Anything one person or couple gets: a bedroom, a bed in a shared room, a couch.</p>
        <SpacesEditor spaces={trip.spaces} onChange={(spaces) => set({ spaces })} />
      </section>

      <section className="mt-8">
        <h2 className="mb-1 text-[20px] font-bold">People</h2>
        <p className="mb-3 text-[15px] text-ink-soft">Add each person. Couples share one space and enter numbers together.</p>
        <PeopleEditor parties={trip.parties} onChange={(parties) => set({ parties })} />
      </section>

      {problems.length > 0 && trip.parties.length + trip.spaces.length > 0 && (
        <ul className="mt-6 flex flex-col gap-1.5 text-[15px] text-ink-soft">
          {problems.map((p) => (
            <li key={p}>• {p}</li>
          ))}
        </ul>
      )}

      <BottomBar>
        <div className={`text-center text-[15px] font-semibold ${count.ok ? 'text-pine-600' : 'text-amber-ink'}`} aria-live="polite">
          {count.text} {count.ok ? '✓' : ''}
          {!count.ok && count.hint && trip.parties.length + trip.spaces.length > 0 && <div className="font-normal">{count.hint}</div>}
        </div>
        <Button
          block
          disabled={problems.length > 0}
          onClick={() => {
            setPlay((s) => ({ ...s, phase: 'bidding', bids: {}, result: undefined }))
            nav('/play/bid')
          }}
        >
          Start bidding
        </Button>
      </BottomBar>
    </Page>
  )
}
