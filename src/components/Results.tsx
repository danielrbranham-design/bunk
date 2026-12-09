// Reveal cards, proof table, flag messages and the share card. Reused by the real reveal (M4/M5).
import { useState } from 'react'
import type { EngineOutput, PartyResult } from '../../supabase/functions/_shared/engine/index.ts'
import { money } from '../lib/money.ts'
import { partyLabel, peopleCount, type Trip, type TripParty } from '../lib/trip.ts'
import { SpacePhoto } from './ui.tsx'

interface Ctx {
  trip: Trip
  result: EngineOutput
}

const partyById = (trip: Trip, id: string) => trip.parties.find((p) => p.id === id) as TripParty
const spaceById = (trip: Trip, id: string) => trip.spaces.find((s) => s.id === id)!
const occupantOf = (ctx: Ctx, spaceId: string) => partyById(ctx.trip, ctx.result.results.find((r) => r.spaceId === spaceId)!.partyId)

export function RevealCards({ trip, result, animate }: Ctx & { animate: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ul className="flex flex-col gap-3">
      {result.results.map((r, i) => {
        const p = partyById(trip, r.partyId)
        const s = spaceById(trip, r.spaceId)
        const isOpen = open === r.partyId
        return (
          <li
            key={r.partyId}
            className={`overflow-hidden rounded-3xl bg-white ring-1 ring-sand-200 ${animate ? 'animate-rise' : ''}`}
            style={animate ? { animationDelay: `${i * 140}ms` } : undefined}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : r.partyId)}
              className="flex w-full items-center gap-3 p-3 text-left active:bg-sand-50"
            >
              <SpacePhoto src={s.photo} name={s.name} className="h-16 w-16 shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[18px] font-bold">{partyLabel(p)}</div>
                <div className="truncate text-[15px] text-ink-soft">→ {s.name}</div>
              </div>
              <div className="text-right">
                <div className={`tabular text-[22px] font-extrabold ${r.priceCents < 0 ? 'text-pine-600' : ''}`}>{money(r.priceCents)}</div>
                {p.size === 2 && <div className="tabular text-[13px] text-ink-soft">{money(Math.round(r.priceCents / 2))} each</div>}
              </div>
            </button>
            {!isOpen && <div className="px-3 pb-2.5 text-[13px] font-semibold text-pine-600">Tap to see why it’s fair ›</div>}
            {isOpen && <ProofPanel trip={trip} result={result} r={r} />}
          </li>
        )
      })}
    </ul>
  )
}

function keepLine(wtp: number, price: number, you: string, would: boolean) {
  const diff = wtp - price
  if (diff >= 0) return `${would ? `${you}’d keep` : `${you} keep`} ${money(diff)}`
  return `${would ? `${you}’d pay` : `${you} pay`} ${money(-diff)} more than that`
}

export function ProofPanel({ trip, result, r }: Ctx & { r: PartyResult }) {
  const p = partyById(trip, r.partyId)
  const s = spaceById(trip, r.spaceId)
  const you = p.size === 2 ? 'you two' : 'you'
  const You = p.size === 2 ? 'You two' : 'You'
  const ownWtp = r.priceCents + r.surplusCents
  const fair = trip.mode === 'fair_price'
  const better = r.proof.filter((x) => x.wouldBeSurplusCents > r.surplusCents)
  const onlyRounding = better.length > 0 && better.every((x) => x.wouldBeSurplusCents - r.surplusCents <= 1)

  return (
    <div className="border-t border-sand-200 bg-sand-50 px-3 pt-3 pb-4">
      <div className="rounded-2xl bg-pine-50 p-3 ring-1 ring-pine-100">
        <div className="text-[13px] font-bold tracking-wide text-pine-700 uppercase">Your space</div>
        <div className="mt-0.5 text-[17px] font-bold">{s.name}</div>
        <p className="mt-1 text-[15px] leading-snug">
          Costs <b className="tabular">{money(r.priceCents)}</b>. {You} said it’s worth <b className="tabular">{money(ownWtp)}</b> →{' '}
          <b className="tabular text-pine-700">{keepLine(ownWtp, r.priceCents, you, false)}</b>.
        </p>
      </div>

      {r.proof.length > 0 ? (
        <>
          <div className="mt-4 mb-2 text-[13px] font-bold tracking-wide text-ink-soft uppercase">Every other space {you} could take</div>
          <ul className="flex flex-col gap-2">
            {r.proof.map((x) => {
              const other = occupantOf({ trip, result }, x.spaceId)
              const delta = x.wouldBeSurplusCents - r.surplusCents
              const verdict =
                delta < 0 ? `${money(-delta)} worse than yours` : delta === 0 ? 'Same as yours (a tie)' : delta === 1 ? '1¢ more (rounding)' : `${money(delta)} better`
              return (
                <li key={x.spaceId} className="rounded-2xl bg-white p-3 ring-1 ring-sand-200">
                  <div className="text-[16px] font-semibold">
                    {partyLabel(other)}’s space · <span className="font-normal text-ink-soft">{spaceById(trip, x.spaceId).name}</span>
                  </div>
                  <p className="mt-1 text-[15px] leading-snug">
                    Costs <b className="tabular">{money(x.priceCents)}</b>
                    {!fair && ' (your same share)'}. {You} said <b className="tabular">{money(x.yourWtpCents)}</b> →{' '}
                    {keepLine(x.yourWtpCents, x.priceCents, you, true)}.
                  </p>
                  <div className={`mt-1.5 text-[14px] font-semibold ${delta <= 0 ? 'text-pine-600' : delta === 1 ? 'text-ink-soft' : 'text-amber-ink'}`}>
                    {delta <= 0 ? '✓ ' : ''}
                    {verdict}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <p className="mt-3 text-[15px] text-ink-soft">This is the only space that fits {you}.</p>
      )}

      <p className="mt-4 text-[15px] leading-snug font-semibold">
        {fair
          ? better.length === 0
            ? `No other space would leave ${you} better off at these prices. That’s why it’s fair.`
            : onlyRounding
              ? 'Prices are rounded to whole cents and this total can’t split perfectly evenly, so one space comes out 1¢ better. Otherwise, nothing beats yours.'
              : 'Another space would leave you better off — this shouldn’t happen. Please tell Daniel.'
          : 'Even split: everyone pays the same per person, so prices don’t balance out who got the better room. Rooms were picked to make the group happiest overall.'}
      </p>
    </div>
  )
}

export function FlagNotices({ trip, result }: Ctx) {
  const items: { tone: 'warn' | 'bad'; text: string }[] = []
  for (const c of result.flags.capConflicts) {
    const p = partyById(trip, c.partyId)
    const r = result.results.find((x) => x.partyId === c.partyId)!
    items.push({
      tone: 'warn',
      text: `${partyLabel(p)}’s budget limit is ${money(c.capCents)}; the ${trip.mode === 'fair_price' ? 'fair ' : ''}price for ${spaceById(trip, r.spaceId).name} is ${money(c.priceCents)}.`,
    })
  }
  if (result.flags.negativePrice) {
    for (const r of result.results.filter((x) => x.priceCents < 0)) {
      items.push({
        tone: 'warn',
        text: `${partyLabel(partyById(trip, r.partyId))} gets paid ${money(-r.priceCents)} to take ${spaceById(trip, r.spaceId).name}. Everyone valued it so far below the other spaces that this is the only way nobody would want to swap.`,
      })
    }
  }
  if (result.flags.groupValuesBelowPrice) {
    const valued = result.results.reduce((a, r) => a + r.priceCents + r.surplusCents, 0)
    items.push({
      tone: 'bad',
      text: `Everyone’s numbers for their spaces add up to ${money(valued)}, which is ${money((trip.totalCents ?? 0) - valued)} less than the ${money(trip.totalCents ?? 0)} total. The prices still cover the total, so some people pay more than they said their space is worth.`,
    })
  }
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      {items.map((it) => (
        <div
          key={it.text}
          className={`rounded-2xl p-3.5 text-[15px] leading-snug ring-1 ${it.tone === 'bad' ? 'bg-rust-soft text-rust ring-rust/20' : 'bg-amber-soft text-amber-ink ring-amber-ink/15'}`}
        >
          {it.text}
        </div>
      ))}
    </div>
  )
}

export function ShareCard({ trip, result }: Ctx) {
  const people = peopleCount(trip)
  return (
    <div className="overflow-hidden rounded-3xl bg-pine-600 text-white shadow-lg">
      {trip.coverPhoto && <img src={trip.coverPhoto} alt="" referrerPolicy="no-referrer" className="h-40 w-full object-cover" />}
      <div className="px-5 pt-5 pb-4">
        <div className="text-[13px] font-bold tracking-widest text-pine-100 uppercase">Bunk</div>
        <div className="mt-1 text-[26px] leading-tight font-extrabold tracking-tight break-words">{trip.name}</div>
        <div className="tabular mt-1 text-[16px] text-pine-100">
          {people} people · {money(trip.totalCents ?? 0)}
        </div>
        <div className="mt-3 text-[16px] leading-snug font-semibold">
          {trip.mode === 'fair_price' ? 'Everyone is in the room they’d pick at these prices.' : 'Even split — everyone pays the same per person.'}
        </div>
      </div>
      <ul className="divide-y divide-white/10 bg-pine-700/60">
        {result.results.map((r) => {
          const p = partyById(trip, r.partyId)
          return (
            <li key={r.partyId} className="flex items-baseline gap-3 px-5 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{partyLabel(p)}</span>
              <span className="min-w-0 max-w-[40%] truncate text-[14px] text-pine-100">{spaceById(trip, r.spaceId).name}</span>
              <span className="tabular text-[17px] font-bold">{money(r.priceCents)}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
