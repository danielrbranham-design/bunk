// One person's private numbers. Used by pass-the-phone (M1) and the real bid screen (M3).
import { useState } from 'react'
import { MAX_CENTS } from '../../supabase/functions/_shared/engine/validate.ts'
import { money } from '../lib/money.ts'
import { canTake, evenShareCents, partyLabel, type Trip, type TripParty } from '../lib/trip.ts'
import { BottomBar, Button, Card, MoneyField, Notice, SpacePhoto } from './ui.tsx'

export interface BidDraft {
  wtp: Record<string, number>
  capCents?: number
}

export function BidForm({
  trip,
  party,
  onSubmit,
  submitLabel = 'Done — hide my numbers',
}: {
  trip: Trip
  party: TripParty
  onSubmit: (b: BidDraft) => void
  submitLabel?: string
}) {
  const spaces = trip.spaces.filter((s) => canTake(party, s))
  const [wtp, setWtp] = useState<Record<string, number | null>>({})
  const [cap, setCap] = useState<number | null>(null)
  const [showCap, setShowCap] = useState(false)
  const anchor = evenShareCents(trip, party)
  const couple = party.size === 2
  const missing = spaces.filter((s) => wtp[s.id] === null || wtp[s.id] === undefined).length
  const tooBig = spaces.some((s) => (wtp[s.id] ?? 0) > MAX_CENTS) || (cap ?? 0) > MAX_CENTS

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">{partyLabel(party)}, what’s each space worth to {couple ? 'you two' : 'you'}?</h1>
        <p className="mt-2 text-[16px] leading-relaxed text-ink-soft">
          For each one, enter the <b className="text-ink">most {couple ? 'you two' : 'you'}’d pay for it, for the whole trip</b>. Be honest — you’ll
          never pay more than your number, and nobody else sees it.
        </p>
      </div>

      <Notice>
        Even split would be <b className="tabular">{money(anchor)}</b> {couple ? 'for you two' : 'for you'}. Spaces you like more are worth more than
        that; ones you like less, less.
      </Notice>

      {spaces.map((s, i) => (
        <Card key={s.id} className="flex flex-col gap-3 p-3">
          <div className="flex gap-3">
            <SpacePhoto src={s.photo} name={s.name} className="h-20 w-20 shrink-0 rounded-2xl" />
            <div className="min-w-0 pt-1">
              <div className="text-[18px] font-bold">{s.name}</div>
              {s.note && <div className="text-[15px] text-ink-soft">{s.note}</div>}
              {s.capacity === 2 && <div className="mt-1 text-[13px] font-semibold text-pine-600">Fits a couple</div>}
            </div>
          </div>
          <MoneyField
            label={`Most ${couple ? 'you two' : 'you'}’d pay for ${s.name}, whole trip`}
            cents={wtp[s.id]}
            onChange={(c) => setWtp((w) => ({ ...w, [s.id]: c }))}
            big
            placeholder={i === 0 ? String(Math.round(anchor / 100)) : ''}
          />
        </Card>
      ))}

      {showCap ? (
        <Card className="flex flex-col gap-2">
          <MoneyField
            label="Budget limit (optional)"
            cents={cap}
            onChange={setCap}
            hint="The most you can pay in total. If the fair price for your space is higher, the group sees a heads-up — it doesn’t change the math."
          />
          <Button
            variant="ghost"
            onClick={() => {
              setCap(null)
              setShowCap(false)
            }}
          >
            No budget limit
          </Button>
        </Card>
      ) : (
        <Button variant="ghost" onClick={() => setShowCap(true)}>
          + Add a budget limit (optional)
        </Button>
      )}

      <BottomBar>
        {missing > 0 && (
          <p className="text-center text-[15px] text-ink-soft">
            {missing} space{missing === 1 ? '' : 's'} still need{missing === 1 ? 's' : ''} a number ($0 is fine)
          </p>
        )}
        {tooBig && <p className="text-center text-[15px] text-rust">That’s more than $10,000,000 — check the number.</p>}
        <Button
          block
          disabled={missing > 0 || tooBig}
          onClick={() => {
            const out: Record<string, number> = {}
            for (const s of spaces) out[s.id] = wtp[s.id] as number
            onSubmit(cap === null ? { wtp: out } : { wtp: out, capCents: cap })
          }}
        >
          {submitLabel}
        </Button>
      </BottomBar>
    </div>
  )
}
