import type { EngineOutput } from '../../supabase/functions/_shared/engine/index.ts'
import { money } from './money.ts'
import { partyLabel, peopleCount, type Trip } from './trip.ts'

/** Plain text for the group chat: who gets which space and pays what. */
export function groupChatText(trip: Trip, result: EngineOutput): string {
  const lines = [`${trip.name} — rooms & prices (via Bunk)`, '']
  for (const r of result.results) {
    const p = trip.parties.find((x) => x.id === r.partyId)!
    const s = trip.spaces.find((x) => x.id === r.spaceId)!
    const each = p.size === 2 ? ` (${money(Math.round(r.priceCents / 2))} each)` : ''
    lines.push(`${partyLabel(p)} → ${s.name}: ${money(r.priceCents)}${each}`)
  }
  lines.push('')
  lines.push(`Total ${money(trip.totalCents ?? 0)} · ${peopleCount(trip)} people`)
  lines.push(
    trip.mode === 'fair_price'
      ? 'Everyone is in the room they’d pick at these prices.'
      : 'Even split: everyone pays the same per person.',
  )
  return lines.join('\n')
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older in-app browsers: fall back to a hidden textarea
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    ta.remove()
    return ok
  }
}

/** Native share sheet on phones; copies instead where there isn't one. Returns what happened. */
export async function shareText(text: string, title: string): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'failed' // user closed the sheet
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed'
}
